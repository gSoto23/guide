import { Inject, Injectable } from "@nestjs/common";
import type {
  AccountDetail,
  AccountHouseSheet,
  AccountList,
  AccountsQuery,
  StaffGuideView,
} from "@guidesk/contracts";
import {
  accountCounts,
  accountDetail,
  accountHouseSheet,
  addTopUp,
  correctTopUp,
  listAccounts,
  PlanAdminError,
  setPlans,
  type DbHandle,
  type SetPlansInput,
} from "@guidesk/db";
import { ApiProblem } from "../common/problem.js";
import type { GuideLanguage } from "@guidesk/domain";
import { DB_HANDLE } from "../database/database.module.js";
import { GuidePreviewService } from "../guest/guide-preview.service.js";
import { PhotosService } from "../photos/photos.service.js";
import { zoneOf } from "../properties/property-mapper.js";
import { AdminLogService } from "./admin-log.service.js";
import type { StaffCaller } from "./businesses.service.js";

function problemOf(error: unknown): never {
  if (error instanceof PlanAdminError) {
    if (error.code === "not_found") throw new ApiProblem(404, "not_found");
    if (error.code === "plan_changed") {
      throw new ApiProblem(409, "plan_changed", "The plan changed since you opened the account.");
    }
    if (error.code === "free_limit_reached") {
      throw new ApiProblem(409, "free_limit_reached", "An account holds at most 2 Free houses.");
    }
    if (error.code === "not_lower") {
      throw new ApiProblem(422, "validation_failed", error.message, {
        fields: { remaining: ["not_lower"] },
      });
    }
    throw new ApiProblem(422, "validation_failed", error.message);
  }
  throw error;
}

/**
 * Host accounts from the admin portal (spec 027 US6, FR-030 to FR-034): the list, one account,
 * the houses' plans and the account's plan settings (spec 034a), and top-ups. On the owner handle:
 * staff are not members of the workspaces, and every change writes its admin record in its own
 * transaction.
 */
@Injectable()
export class AccountsService {
  constructor(
    @Inject(DB_HANDLE) private readonly handle: DbHandle,
    private readonly photos: PhotosService,
    private readonly previews: GuidePreviewService,
    private readonly log: AdminLogService,
  ) {}

  async list(query: AccountsQuery): Promise<AccountList> {
    const page = await listAccounts(this.handle.db, {
      q: query.q,
      page: query.page,
      status: query.status,
    });
    // Spec 039 (drawing 08): the chips count the search's matches whatever filter is chosen.
    const counts = await accountCounts(this.handle.db, { q: query.q });
    return {
      ...page,
      counts: { all: counts.accounts, cardFailed: counts.cardFailed, atCap: counts.atCap },
    };
  }

  async detail(workspaceId: string): Promise<AccountDetail> {
    const found = await accountDetail(this.handle.db, workspaceId);
    if (!found) throw new ApiProblem(404, "not_found");
    const photos = await this.photos.memberImages(
      found.houses.map((house) => house.coverMediaId),
      this.handle.db,
    );
    return {
      ...found,
      houses: found.houses.map(({ coverMediaId, districtCode, city, ...house }) => {
        const photo = coverMediaId ? photos.get(coverMediaId) : undefined;
        return {
          ...house,
          photoUrl: photo ? (photo.smallUrl ?? photo.url) : null,
          zone: zoneOf({ districtCode, city }),
        };
      }),
    };
  }

  /** Spec 046 FR-B02: one house's read-only sheet; 404 for a house of another account. */
  async house(workspaceId: string, propertyId: string): Promise<AccountHouseSheet> {
    const found = await accountHouseSheet(this.handle.db, workspaceId, propertyId);
    if (!found) throw new ApiProblem(404, "not_found");
    const { coverMediaId, districtCode, city, ...sheet } = found;
    const photo = coverMediaId
      ? (await this.photos.memberImages([coverMediaId], this.handle.db)).get(coverMediaId)
      : undefined;
    return {
      ...sheet,
      photoUrl: photo?.url ?? null,
      zone: zoneOf({ districtCode, city }),
    };
  }

  /**
   * Spec 047 FR-A02 to FR-A07: the house's published guide as staff read it. The admin record is
   * written after the build, in the staff request's own transaction (outside the guest context the
   * build runs in), and before the answer, so no answer goes out without it.
   */
  async guide(
    caller: StaffCaller,
    workspaceId: string,
    propertyId: string,
    lang: GuideLanguage | undefined,
  ): Promise<StaffGuideView> {
    const view = await this.previews.staffView(workspaceId, propertyId, lang);
    await this.log.record({
      staffUserId: caller.userId,
      action: "guide.viewed",
      targetKind: "property",
      targetId: propertyId,
      after: { workspaceId, language: view.language, version: view.version },
    });
    return view;
  }

  async setPlans(
    caller: StaffCaller,
    workspaceId: string,
    body: Omit<SetPlansInput, "workspaceId" | "houses"> & {
      properties: SetPlansInput["houses"];
    },
  ): Promise<AccountDetail> {
    const { properties: houses, ...settings } = body;
    await setPlans(this.handle.db, caller, { workspaceId, houses, ...settings }).catch(problemOf);
    return this.detail(workspaceId);
  }

  async addTopUp(
    caller: StaffCaller,
    workspaceId: string,
    body: { replies: number; note: string },
  ): Promise<AccountDetail> {
    await addTopUp(this.handle.db, caller, { workspaceId, ...body }).catch(problemOf);
    return this.detail(workspaceId);
  }

  async correctTopUp(
    caller: StaffCaller,
    workspaceId: string,
    topUpId: string,
    body: { remaining: number; note: string },
  ): Promise<AccountDetail> {
    await correctTopUp(this.handle.db, caller, { workspaceId, topUpId, ...body }).catch(problemOf);
    return this.detail(workspaceId);
  }
}
