import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BadRequestException,
  ConflictException,
  type ArgumentsHost,
} from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import mongoose, { mongo } from "mongoose";
import { MongoExceptionFilter } from "./mongo-exception.filter";
import { ObjectIdParam } from "./object-id.pipe";

/** What the filter hands on to Nest's default handling. */
function handled(error: unknown): unknown {
  let passed: unknown;
  const original = BaseExceptionFilter.prototype.catch;
  BaseExceptionFilter.prototype.catch = function (exception: unknown) {
    passed = exception;
  };
  try {
    new MongoExceptionFilter().catch(error, {} as ArgumentsHost);
  } finally {
    BaseExceptionFilter.prototype.catch = original;
  }
  return passed;
}

describe("MongoExceptionFilter", () => {
  it("turns a cast error (malformed id) into a 400", () => {
    const cast = new mongoose.Error.CastError("ObjectId", "abc", "_id");
    assert.ok(handled(cast) instanceof BadRequestException);
  });

  it("turns a duplicate key into a 409", () => {
    const dup = new mongo.MongoServerError({ message: "E11000", code: 11000 });
    assert.ok(handled(dup) instanceof ConflictException);
  });

  it("leaves other database errors to Nest (500)", () => {
    const other = new mongo.MongoServerError({ message: "boom", code: 2 });
    assert.equal(handled(other), other);
  });
});

describe("ObjectIdParam", () => {
  it("accepts a 24-hex id", () => {
    assert.equal(
      ObjectIdParam.transform("6ab7d04ffb5027914b128aed"),
      "6ab7d04ffb5027914b128aed"
    );
  });

  it("rejects anything else with a 400", () => {
    for (const bad of [
      "abc",
      "",
      "6ab7d04ffb5027914b128aedX",
      "zzzzzzzzzzzzzzzzzzzzzzzz",
    ]) {
      assert.throws(() => ObjectIdParam.transform(bad), BadRequestException);
    }
  });
});
