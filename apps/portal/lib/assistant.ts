/**
 * Assistant settings constants for the portal (feature 007). Kept here instead of importing the
 * values from `@guidesk/contracts`, which would bring zod into the client bundle (plan Performance
 * Budget).
 */
export const INSTRUCTIONS_MAX = 1000;
export const TEST_QUESTION_MAX = 2000;
/** The id of the "test the assistant" panel on the settings page; the property page links to it. */
export const ASSISTANT_TEST_ANCHOR = "assistant-test";
