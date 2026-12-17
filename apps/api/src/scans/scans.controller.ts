import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import {
  createScanRequestSchema,
  listScansQuerySchema,
  type CreateScanRequest,
  type ListScansQuery,
} from "@foodscanner/shared";
import { CurrentUser } from "../auth/current-user.decorator";
import type { RequestUser } from "../auth/auth.types";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ScansService } from "./scans.service";
import { ObjectIdParam } from "../common/object-id.pipe";

@Controller()
export class ScansController {
  constructor(private readonly scans: ScansService) {}

  @Post("scans")
  create(
    @CurrentUser() user: RequestUser,
    @Body(new ZodValidationPipe(createScanRequestSchema))
    body: CreateScanRequest
  ) {
    return this.scans.create(user, body);
  }

  /** Removes a Recent scans row for good (the product stays in the catalog). */
  @Delete("scans/:id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: RequestUser,
    @Param("id", ObjectIdParam) id: string
  ) {
    return this.scans.remove(user, id);
  }

  /** Household recents (Home). */
  @Get("scans")
  listForHousehold(
    @CurrentUser() user: RequestUser,
    @Query(new ZodValidationPipe(listScansQuerySchema)) query: ListScansQuery
  ) {
    return this.scans.listForHousehold(user, query);
  }

  @Get("household-members/:id/scans")
  listForMember(
    @CurrentUser() user: RequestUser,
    @Param("id", ObjectIdParam) id: string,
    @Query(new ZodValidationPipe(listScansQuerySchema)) query: ListScansQuery
  ) {
    return this.scans.listForMember(user, id, query);
  }
}
