import { Module } from "@nestjs/common";
import { AliasModule } from "../alias/alias.module";
import { ConsensusModule } from "../consensus/consensus.module";
import { AdminReviewController } from "./admin-review.controller";
import { AdminReviewService } from "./admin-review.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";

@Module({
  imports: [AliasModule, ConsensusModule],
  controllers: [AdminController, AdminReviewController],
  providers: [AdminService, AdminReviewService],
})
export class AdminModule {}
