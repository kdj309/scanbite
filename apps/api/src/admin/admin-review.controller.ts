import { Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { Roles } from "../auth/roles.decorator";
import { ObjectIdParam } from "../common/object-id.pipe";
import { AdminReviewService } from "./admin-review.service";

@Controller("admin")
@Roles("admin")
export class AdminReviewController {
  constructor(private readonly review: AdminReviewService) {}

  /** Photo reads waiting for a person to check them. */
  @Get("review-queue")
  reviewQueue() {
    return this.review.reviewQueue();
  }

  @Post("review-queue/:id/approve")
  approve(@Param("id", ObjectIdParam) id: string) {
    return this.review.approve(id);
  }

  @Post("review-queue/:id/reject")
  reject(@Param("id", ObjectIdParam) id: string) {
    return this.review.reject(id);
  }

  /** Jobs that used up their retries (kept 30 days). */
  @Get("dead-letters")
  deadLetters() {
    return this.review.deadLetters();
  }

  @Post("dead-letters/:id/replay")
  @HttpCode(204)
  replay(@Param("id") id: string) {
    return this.review.replay(id);
  }
}
