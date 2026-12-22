import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { DbHandle } from "@guidesk/db";
import { encodeTvLink, TV_LINK_BYTES } from "@guidesk/domain";
import type { KeyManagementPort } from "@guidesk/integrations";
import { createDataKeyStore, type Vault } from "@guidesk/vault";
import { VaultDecrypter } from "@guidesk/vault/decrypt";
import { DB_HANDLE } from "../database/database.module.js";
import { KEY_MANAGEMENT, VAULT } from "../integrations/integrations.module.js";

/** The SHA-256 of a normalised TV link: the only way a link is looked up (D3 condition 3). */
export function hashTvLink(link: string): string {
  return createHash("sha256").update(link).digest("hex");
}

/** A new TV link: 80 random bits, made from nothing the request carries. */
export function newTvLink(): string {
  return encodeTvLink(randomBytes(TV_LINK_BYTES));
}

/**
 * The house's TV link (spec 040 FR-I01): generated here, stored as vault ciphertext bound to its
 * row and as a hash, and decrypted only for the host's «Copiar enlace». Never logged.
 */
@Injectable()
export class TvLinkSecrets {
  private readonly decrypter: VaultDecrypter;

  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    @Inject(VAULT) private readonly vault: Vault,
    @Inject(KEY_MANAGEMENT) kms: KeyManagementPort,
  ) {
    this.decrypter = new VaultDecrypter(kms);
  }

  private aad(workspaceId: string, rowId: string) {
    return { workspaceId, table: "tv_screen", column: "token_ciphertext", rowId };
  }

  /** What a new link's row stores: the hash for lookups and the ciphertext bound to the row. */
  async seal(workspaceId: string, rowId: string, link: string) {
    const encrypted = await this.vault.encrypt(
      createDataKeyStore(this.handle.db),
      this.aad(workspaceId, rowId),
      link,
    );
    return {
      tokenHash: hashTvLink(link),
      tokenCiphertext: encrypted.ciphertext,
      dataKeyId: encrypted.dataKeyId,
    };
  }

  async link(workspaceId: string, rowId: string, dataKeyId: string, ciphertext: Buffer) {
    return this.decrypter.decryptText(
      createDataKeyStore(this.handle.db),
      { ...this.aad(workspaceId, rowId), dataKeyId },
      ciphertext,
    );
  }
}
