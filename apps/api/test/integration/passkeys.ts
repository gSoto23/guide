import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from "node:crypto";
import type { systemQuery } from "./helpers.js";
import { PORTAL_URL, updateCookies, type createTestApp } from "./test-app.js";

type Ctx = Awaited<ReturnType<typeof createTestApp>>;

/** A passkey whose private key the test holds, as a phone or a computer would. */
export interface TestPasskey {
  id: string;
  key: KeyObject;
  /** The public key as COSE: EC2, ES256, P-256 and the two coordinates. */
  cose: Buffer;
}

const sha = (data: Buffer | string) => createHash("sha256").update(data).digest();

export function newPasskey(): TestPasskey {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { x, y } = publicKey.export({ format: "jwk" });
  const cose = Buffer.concat([
    Buffer.from("a5010203262001215820", "hex"),
    Buffer.from(x!, "base64url"),
    Buffer.from("225820", "hex"),
    Buffer.from(y!, "base64url"),
  ]);
  return { id: randomBytes(16).toString("base64url"), key: privateKey, cose };
}

/** A passkey `email` already had, straight in the database. */
export async function passkeyOf(
  db: ReturnType<typeof systemQuery>,
  email: string,
): Promise<TestPasskey> {
  const passkey = newPasskey();
  await db.query(
    `INSERT INTO passkey (id, public_key, user_id, credential_id, counter, device_type, backed_up)
     SELECT $2, $3, id, $2, 0, 'singleDevice', false FROM "user" WHERE email = $1`,
    [email, passkey.id, passkey.cose.toString("base64")],
  );
  return passkey;
}

const clientData = (type: "webauthn.get" | "webauthn.create", challenge: string) =>
  Buffer.from(JSON.stringify({ type, challenge, origin: PORTAL_URL, crossOrigin: false }));

const post = (ctx: Ctx, path: string, cookie: string, response: object) =>
  ctx.fastify.inject({
    method: "POST",
    url: `/api/auth/passkey/${path}`,
    headers: { origin: PORTAL_URL, cookie, "content-type": "application/json" },
    payload: { response },
  });

const ask = (ctx: Ctx, path: string, cookie: string) =>
  ctx.fastify.inject({
    method: "GET",
    url: `/api/auth/passkey/${path}`,
    headers: { origin: PORTAL_URL, cookie },
  });

/** Signs in with the passkey from a browser holding `cookie`, and returns that browser's cookies. */
export async function usePasskey(ctx: Ctx, cookie: string, passkey: TestPasskey): Promise<string> {
  const asked = await ask(ctx, "generate-authenticate-options", cookie);
  const { challenge, rpId } = asked.json() as { challenge: string; rpId: string };
  const client = clientData("webauthn.get", challenge);
  // The site, "the person is there and was verified", and the use counter.
  const data = Buffer.concat([sha(rpId), Buffer.from([5, 0, 0, 0, 1])]);
  const jar = updateCookies(cookie, asked.headers["set-cookie"]);
  const verified = await post(ctx, "verify-authentication", jar, {
    id: passkey.id,
    rawId: passkey.id,
    type: "public-key",
    clientExtensionResults: {},
    response: {
      clientDataJSON: client.toString("base64url"),
      authenticatorData: data.toString("base64url"),
      signature: sign("sha256", Buffer.concat([data, sha(client)]), passkey.key).toString(
        "base64url",
      ),
    },
  });
  if (verified.statusCode !== 200)
    throw new Error(`passkey sign-in failed: ${verified.statusCode} ${verified.body}`);
  return updateCookies(jar, verified.headers["set-cookie"]);
}

export interface Answer {
  status: number;
  code: string | null;
}

/**
 * «Agregar passkey»: asks for the options and registers a new one. A refused start is answered
 * without finishing; `finish` sends the registration even so, to see that step refused too.
 */
export async function addPasskey(
  ctx: Ctx,
  cookie: string,
): Promise<{ start: Answer; finish: Answer }> {
  const answer = (response: { statusCode: number; json: () => unknown }): Answer => ({
    status: response.statusCode,
    code: (response.json() as { code?: string }).code ?? null,
  });
  const asked = await ask(ctx, "generate-register-options", cookie);
  const options = asked.json() as { challenge?: string; rp?: { id: string } };
  const passkey = newPasskey();
  const raw = Buffer.from(passkey.id, "base64url");
  // The site, "there, verified, and with a new key", the counter, the model and the key.
  const data = Buffer.concat([
    sha(options.rp?.id ?? ""),
    Buffer.from([0x45, 0, 0, 0, 0]),
    Buffer.alloc(16),
    Buffer.from([0, raw.length]),
    raw,
    passkey.cose,
  ]);
  // CBOR: { fmt: "none", attStmt: {}, authData: <bytes> }.
  const attestation = Buffer.concat([
    Buffer.from("a363666d74646e6f6e656761747453746d74a068617574684461746158", "hex"),
    Buffer.from([data.length]),
    data,
  ]);
  const finished = await post(
    ctx,
    "verify-registration",
    updateCookies(cookie, asked.headers["set-cookie"]),
    {
      id: passkey.id,
      rawId: passkey.id,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        clientDataJSON: clientData("webauthn.create", options.challenge ?? "").toString(
          "base64url",
        ),
        attestationObject: attestation.toString("base64url"),
        transports: ["internal"],
      },
    },
  );
  return { start: answer(asked), finish: answer(finished) };
}
