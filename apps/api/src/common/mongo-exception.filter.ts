import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  Logger,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { mongo } from "mongoose";
import { Error as MongooseError } from "mongoose";

/**
 * Database errors that are the caller's fault, not ours: a value that
 * can't be cast (e.g. a malformed id that slipped past validation) is a
 * 400, and a duplicate of something unique is a 409. Both get Nest's usual
 * error body. Both are still logged, since they can also mean a server
 * bug. Everything else goes to Nest's default handling (500).
 */
@Catch(MongooseError.CastError, mongo.MongoServerError)
export class MongoExceptionFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(MongoExceptionFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    if (
      error instanceof MongooseError.CastError ||
      (error instanceof mongo.MongoServerError && error.code === 11000)
    ) {
      this.logger.warn(`${error.name}: ${error.message}`);
    }
    if (error instanceof MongooseError.CastError) {
      return super.catch(new BadRequestException("Invalid id"), host);
    }
    if (error instanceof mongo.MongoServerError && error.code === 11000) {
      return super.catch(new ConflictException("Already exists"), host);
    }
    return super.catch(error, host);
  }
}
