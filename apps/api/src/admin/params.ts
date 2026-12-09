import { Param, ParseUUIDPipe } from "@nestjs/common";
import { ApiProblem } from "../common/problem.js";

const uuid = new ParseUUIDPipe({ exceptionFactory: () => new ApiProblem(404, "not_found") });

/** A path ID: a malformed one reads as not found, like an unknown one. */
export const IdParam = (name: string) => Param(name, uuid);
