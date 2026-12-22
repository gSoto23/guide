import { SetMetadata } from "@nestjs/common";

/** Metadata key of `@ExampleStayAllowed()`. */
export const EXAMPLE_STAY_ALLOWED = "guidesk:example-stay-allowed";

/**
 * Spec 039 (the auditor's answer (b)): a guest write the public example stay may make. Every other
 * guest write from a device session on that stay answers 409 `example_stay` before it writes
 * anything (`GuestInterceptor`). Only the session exchanges (`/s/`, `?r=` and the TV's `/t/`),
 * opens, reveals, verification and chat messages carry it; none of them reaches a person.
 */
export const ExampleStayAllowed = (): MethodDecorator => SetMetadata(EXAMPLE_STAY_ALLOWED, true);
