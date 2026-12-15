import { Injectable } from "@nestjs/common";
import { and, asc, eq, isNull, ne } from "drizzle-orm";
import {
  ADMIN_LIST_MAX,
  type SouvenirList,
  type SouvenirShop,
  type SouvenirView,
} from "@guidesk/contracts";
import { business, networkImage, souvenir } from "@guidesk/db";
import { ApiProblem } from "../common/problem.js";
import { RequestDb } from "../database/request-db.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";
import { NetworkImagesService } from "./images.service.js";
import { onlyRow } from "./rows.js";

type SouvenirRow = typeof souvenir.$inferSelect;
type ImageRow = typeof networkImage.$inferSelect;
type SouvenirImage = Pick<ImageRow, "status" | "variants">;

const IMAGE_TAKEN = () =>
  new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
    fields: { imageId: ["unavailable"] },
  });

/** A second souvenir given the same photo at the same time (unique index souvenir_image_uq). */
function imageTaken(error: unknown): never {
  const cause = (error as { cause?: { code?: string; constraint?: string } }).cause;
  if (cause?.code === "23505" && cause.constraint === "souvenir_image_uq") throw IMAGE_TAKEN();
  throw error;
}

export interface SouvenirInput {
  shopId: string;
  name: string;
  points: number;
  costCrc: number;
  active: boolean;
  imageId: string | null;
}

/**
 * The souvenir catalog (spec 027 US5, FR-028, FR-029): each souvenir's shop, name, photo, points
 * and the agreed cost Guidesk pays the shop, Activo or Pausado. Redemptions and shop payments come
 * in 028 and 031.
 */
@Injectable()
export class SouvenirsService {
  constructor(
    private readonly requestDb: RequestDb,
    private readonly images: NetworkImagesService,
    private readonly log: AdminLogService,
  ) {}

  private get tx() {
    return this.requestDb.current();
  }

  /**
   * Ordered by shop, then name; at most ADMIN_LIST_MAX, with their photos in the same query. Demo
   * shops' souvenirs only with «Incluir demo» (spec 035 FR-012).
   */
  async list(includeDemo = false): Promise<SouvenirList> {
    const rows = await this.tx
      .select({
        item: souvenir,
        shop: {
          id: business.id,
          name: business.name,
          status: business.status,
          demo: business.demo,
        },
        image: { status: networkImage.status, variants: networkImage.variants },
      })
      .from(souvenir)
      .innerJoin(business, eq(business.id, souvenir.shopId))
      .leftJoin(networkImage, eq(networkImage.id, souvenir.imageId))
      .where(includeDemo ? undefined : eq(business.demo, false))
      .orderBy(asc(business.name), asc(souvenir.name), asc(souvenir.id))
      .limit(ADMIN_LIST_MAX + 1);
    const shown = rows.slice(0, ADMIN_LIST_MAX);
    return {
      items: await Promise.all(shown.map((row) => this.viewOf(row.item, row.shop, row.image))),
      truncated: rows.length > ADMIN_LIST_MAX,
    };
  }

  /** The shops a souvenir can be given: businesses in Souvenirs that are not out. */
  async shops(): Promise<SouvenirShop[]> {
    return this.tx
      .select({ id: business.id, name: business.name })
      .from(business)
      .where(and(eq(business.category, "souvenirs"), ne(business.status, "out")))
      .orderBy(asc(business.name), asc(business.id));
  }

  async create(caller: StaffCaller, body: SouvenirInput): Promise<SouvenirView> {
    const shop = await this.checkShop(body, null);
    await this.checkImage(body.imageId, null);
    const row = onlyRow(
      await this.tx
        .insert(souvenir)
        .values({ ...body, createdBy: caller.userId })
        .returning()
        .catch(imageTaken),
    );
    await this.log.record({
      staffUserId: caller.userId,
      action: "souvenir.created",
      targetKind: "souvenir",
      targetId: row.id,
      businessId: row.shopId,
      after: this.snapshotOf(row),
    });
    return this.viewOf(row, shop, await this.imageOf(row.imageId));
  }

  async update(
    caller: StaffCaller,
    souvenirId: string,
    body: SouvenirInput & { revision: number },
  ): Promise<SouvenirView> {
    const [current] = await this.tx
      .select()
      .from(souvenir)
      .where(eq(souvenir.id, souvenirId))
      .for("update");
    if (!current) throw new ApiProblem(404, "not_found");
    if (current.revision !== body.revision) throw new ApiProblem(409, "version_conflict");
    const shop = await this.checkShop(body, current);
    await this.checkImage(body.imageId, current);
    const { revision: _revision, ...values } = body;
    const row = onlyRow(
      await this.tx
        .update(souvenir)
        .set({ ...values, revision: current.revision + 1, updatedAt: new Date() })
        .where(eq(souvenir.id, souvenirId))
        .returning()
        .catch(imageTaken),
    );
    await this.log.record({
      staffUserId: caller.userId,
      action: "souvenir.updated",
      targetKind: "souvenir",
      targetId: souvenirId,
      businessId: row.shopId,
      before: this.snapshotOf(current),
      after: this.snapshotOf(row),
    });
    // The replaced photo belongs to nothing else (checkImage), so its files go too.
    if (current.imageId && current.imageId !== row.imageId) {
      await this.images.remove(caller.userId, current.imageId);
    }
    return this.viewOf(row, shop, await this.imageOf(row.imageId));
  }

  /**
   * The shop is in Souvenirs and not out (FR-028). A souvenir may keep a shop that has since left
   * the list, paused: it cannot be active while the shop is out (spec edge case).
   */
  private async checkShop(body: SouvenirInput, current: SouvenirRow | null) {
    const [shop] = await this.tx
      .select({
        id: business.id,
        name: business.name,
        status: business.status,
        category: business.category,
        demo: business.demo,
      })
      .from(business)
      .where(eq(business.id, body.shopId))
      .limit(1);
    const keepsShop = current !== null && current.shopId === body.shopId;
    const offered = shop && shop.category === "souvenirs" && shop.status !== "out";
    if (!shop || (!offered && !keepsShop)) {
      throw new ApiProblem(422, "validation_failed", "Some fields are invalid.", {
        fields: { shopId: ["not_a_shop"] },
      });
    }
    if (body.active && shop.status === "out") {
      throw new ApiProblem(409, "shop_out", "The shop is out of the network.");
    }
    return { id: shop.id, name: shop.name, status: shop.status, demo: shop.demo };
  }

  /** A staff upload with no business, not rejected, and no other souvenir's photo. */
  private async checkImage(imageId: string | null, current: SouvenirRow | null) {
    if (imageId === null || imageId === current?.imageId) return;
    const [image] = await this.tx
      .select({ id: networkImage.id, status: networkImage.status })
      .from(networkImage)
      .where(and(eq(networkImage.id, imageId), isNull(networkImage.businessId)))
      .limit(1);
    const [taken] = await this.tx
      .select({ id: souvenir.id })
      .from(souvenir)
      .where(eq(souvenir.imageId, imageId))
      .limit(1);
    if (!image || image.status === "rejected" || taken) throw IMAGE_TAKEN();
  }

  /** The photo's state, or null when there is none (the row is gone with SET NULL). */
  private async imageOf(imageId: string | null): Promise<SouvenirImage | null> {
    if (!imageId) return null;
    const [image] = await this.tx
      .select({ status: networkImage.status, variants: networkImage.variants })
      .from(networkImage)
      .where(eq(networkImage.id, imageId))
      .limit(1);
    return image ?? null;
  }

  private async viewOf(
    row: SouvenirRow,
    shop: SouvenirView["shop"],
    image: SouvenirImage | null,
  ): Promise<SouvenirView> {
    const imageUrl = image ? await this.images.urlOf(image, "small") : null;
    return {
      id: row.id,
      name: row.name,
      shop,
      points: row.points,
      costCrc: row.costCrc,
      active: row.active,
      imageId: row.imageId,
      imageUrl,
      revision: row.revision,
    };
  }

  private snapshotOf(row: SouvenirRow) {
    return {
      shopId: row.shopId,
      name: row.name,
      points: row.points,
      costCrc: row.costCrc,
      active: row.active,
      imageId: row.imageId,
    };
  }
}
