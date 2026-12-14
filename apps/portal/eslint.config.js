import base from "@guidesk/config/eslint";

const CONFIRM = "Use useConfirm() from components/confirm-dialog (spec 032c FR-026).";

export default [
  ...base,
  { ignores: ["next-env.d.ts", ".next/**"] },
  {
    rules: {
      "no-restricted-globals": ["error", { name: "confirm", message: CONFIRM }],
      "no-restricted-properties": [
        "error",
        { object: "window", property: "confirm", message: CONFIRM },
      ],
    },
  },
];
