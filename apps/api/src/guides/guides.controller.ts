import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from "@nestjs/common";
import { z } from "zod";
import type { FastifyRequest } from "fastify";
import {
  publishSchema,
  type CompletenessView,
  type GuideVersionList,
  type PublishBody,
  type PublishCheck,
  type PublishResult,
  createItemSchema,
  createSectionSchema,
  orderItemsSchema,
  orderSectionsSchema,
  revisionBodySchema,
  shareSectionSchema,
  topicMarkSchema,
  updateItemSchema,
  updateSectionSchema,
  type CreateItemBody,
  type CreateSectionBody,
  type GuideView,
  type OrderItemsBody,
  type OrderSectionsBody,
  type RevisionBody,
  type SectionWriteResult,
  type ShareSectionBody,
  type TopicMarkBody,
  translationActionSchema,
  type TranslationActionBody,
  type UpdateItemBody,
  type UpdateSectionBody,
  versionNumberSchema,
} from "@guidesk/contracts";
import { assertUuid } from "../common/ids.js";
import { Idempotent } from "../common/idempotency.interceptor.js";
import { ZodValidationPipe } from "../common/zod.pipe.js";
import { callerOf, workspaceCallerOf } from "../properties/properties.controller.js";
import { WorkspaceAction } from "../tenancy/workspace-access.guard.js";
import { GuidesService } from "./guides.service.js";
import { PublishService } from "./publish.service.js";

const MANAGE = { capability: "properties.manage" } as const;

/** /api/v1/workspaces/{workspaceId}/properties/{propertyId}/guide (feature 003 contract). */
@Controller("v1/workspaces/:workspaceId/properties/:propertyId/guide")
export class GuidesController {
  constructor(
    private readonly guides: GuidesService,
    private readonly publishing: PublishService,
  ) {}

  @Get("completeness")
  @WorkspaceAction({ support: true })
  completeness(
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<CompletenessView> {
    return this.guides.completeness(workspaceId, propertyId);
  }

  @Get("publish-check")
  @WorkspaceAction({ ...MANAGE, support: true })
  publishCheck(
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<PublishCheck> {
    return this.publishing.check(workspaceId, propertyId);
  }

  @Post("publish")
  @WorkspaceAction({ ...MANAGE, support: true })
  @Idempotent()
  publish(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(publishSchema)) body: PublishBody,
  ): Promise<PublishResult> {
    return this.publishing.publish(workspaceCallerOf(request), workspaceId, propertyId, body);
  }

  @Post("unpublish")
  @WorkspaceAction(MANAGE)
  @HttpCode(204)
  async unpublish(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<void> {
    await this.publishing.unpublish(callerOf(request), workspaceId, propertyId);
  }

  @Get("versions")
  @WorkspaceAction({ support: true })
  versions(
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<GuideVersionList> {
    return this.publishing.versions(workspaceId, propertyId);
  }

  @Post("versions/:number/restore")
  @WorkspaceAction({ ...MANAGE, support: true })
  @HttpCode(200)
  restore(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("number", new ZodValidationPipe(versionNumberSchema)) number: string,
  ): Promise<GuideView> {
    return this.publishing.restore(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      Number(number),
    );
  }

  @Get()
  @WorkspaceAction({ support: true })
  get(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
  ): Promise<GuideView> {
    return this.guides.get(workspaceCallerOf(request), workspaceId, propertyId);
  }

  @Post("sections")
  @WorkspaceAction({ ...MANAGE, support: true })
  @Idempotent()
  createSection(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(createSectionSchema)) body: CreateSectionBody,
  ): Promise<SectionWriteResult> {
    return this.guides.createSection(workspaceCallerOf(request), workspaceId, propertyId, body);
  }

  @Put("sections/order")
  @WorkspaceAction({ ...MANAGE, support: true })
  orderSections(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Body(new ZodValidationPipe(orderSectionsSchema)) body: OrderSectionsBody,
  ): Promise<GuideView> {
    return this.guides.orderSections(workspaceCallerOf(request), workspaceId, propertyId, body);
  }

  @Patch("sections/:sectionId")
  @WorkspaceAction({ ...MANAGE, support: true })
  updateSection(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("sectionId") sectionId: string,
    @Body(new ZodValidationPipe(updateSectionSchema)) body: UpdateSectionBody,
  ): Promise<SectionWriteResult> {
    return this.guides.updateSection(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      sectionId,
      body,
    );
  }

  @Delete("sections/:sectionId")
  @WorkspaceAction({ ...MANAGE, support: true })
  deleteSection(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("sectionId") sectionId: string,
  ): Promise<GuideView> {
    return this.guides.deleteSection(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      sectionId,
    );
  }

  @Post("sections/:sectionId/approve")
  @HttpCode(200)
  @WorkspaceAction({ ...MANAGE, support: true })
  approveSection(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("sectionId") sectionId: string,
    @Body(new ZodValidationPipe(revisionBodySchema)) body: RevisionBody,
  ): Promise<SectionWriteResult> {
    return this.guides.approveSection(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      sectionId,
      body.revision,
    );
  }

  @Post("sections/:sectionId/redraft")
  @HttpCode(202)
  @WorkspaceAction(MANAGE)
  async redraftSection(
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("sectionId") sectionId: string,
  ): Promise<{ queued: true }> {
    await this.guides.redraftSection(workspaceId, propertyId, sectionId);
    return { queued: true };
  }

  @Post("sections/:sectionId/items")
  @WorkspaceAction({ ...MANAGE, support: true })
  @Idempotent()
  createItem(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("sectionId") sectionId: string,
    @Body(new ZodValidationPipe(createItemSchema)) body: CreateItemBody,
  ): Promise<SectionWriteResult> {
    return this.guides.createItem(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      sectionId,
      body,
    );
  }

  @Put("sections/:sectionId/items/order")
  @WorkspaceAction({ ...MANAGE, support: true })
  orderItems(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("sectionId") sectionId: string,
    @Body(new ZodValidationPipe(orderItemsSchema)) body: OrderItemsBody,
  ): Promise<SectionWriteResult> {
    return this.guides.orderItems(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      sectionId,
      body,
    );
  }

  @Patch("items/:itemId")
  @WorkspaceAction({ ...MANAGE, support: true })
  updateItem(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("itemId") itemId: string,
    @Body(new ZodValidationPipe(updateItemSchema)) body: UpdateItemBody,
  ): Promise<SectionWriteResult> {
    return this.guides.updateItem(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      itemId,
      body,
    );
  }

  @Delete("items/:itemId")
  @WorkspaceAction({ ...MANAGE, support: true })
  deleteItem(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("itemId") itemId: string,
    @Body(new ZodValidationPipe(revisionBodySchema)) body: RevisionBody,
  ): Promise<SectionWriteResult> {
    return this.guides.deleteItem(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      itemId,
      body.revision,
    );
  }

  @Post("shared-blocks/:blockId/override")
  @HttpCode(200)
  @WorkspaceAction({ ...MANAGE, support: true })
  overrideBlock(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("blockId") blockId: string,
  ): Promise<SectionWriteResult> {
    assertUuid(blockId);
    return this.guides.overrideBlock(workspaceCallerOf(request), workspaceId, propertyId, blockId);
  }

  /** Spec 032b R4: «Compartir con otras propiedades». */
  @Post("sections/:sectionId/share")
  @WorkspaceAction({ ...MANAGE, support: true })
  shareSection(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("sectionId") sectionId: string,
    @Body(new ZodValidationPipe(shareSectionSchema)) body: ShareSectionBody,
  ): Promise<SectionWriteResult> {
    assertUuid(sectionId);
    return this.guides.shareSection(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      sectionId,
      body,
    );
  }

  @Post("items/:itemId/translations/:language")
  @HttpCode(200)
  @WorkspaceAction({ ...MANAGE, support: true })
  translationAction(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("itemId") itemId: string,
    @Param("language", new ZodValidationPipe(z.enum(["es", "en"]))) language: "es" | "en",
    @Body(new ZodValidationPipe(translationActionSchema)) body: TranslationActionBody,
  ): Promise<SectionWriteResult> {
    return this.guides.translationAction(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      itemId,
      language,
      body,
    );
  }

  @Post("items/:itemId/approve")
  @HttpCode(200)
  @WorkspaceAction({ ...MANAGE, support: true })
  approveItem(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("itemId") itemId: string,
    @Body(new ZodValidationPipe(revisionBodySchema)) body: RevisionBody,
  ): Promise<SectionWriteResult> {
    return this.guides.approveItem(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      itemId,
      body.revision,
    );
  }

  @Put("topics/:topicId")
  @WorkspaceAction({ ...MANAGE, support: true })
  markTopic(
    @Req() request: FastifyRequest,
    @Param("workspaceId") workspaceId: string,
    @Param("propertyId") propertyId: string,
    @Param("topicId") topicId: string,
    @Body(new ZodValidationPipe(topicMarkSchema)) body: TopicMarkBody,
  ): Promise<GuideView> {
    return this.guides.markTopic(
      workspaceCallerOf(request),
      workspaceId,
      propertyId,
      topicId,
      body,
    );
  }
}
