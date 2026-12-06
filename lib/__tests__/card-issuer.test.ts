import { describe, expect, it } from "vitest";
import {
  describeIssuerState,
  isEmptyIssuerEdit,
  issuerClosureSettingsEdit,
  issuerFieldLabel,
} from "@/lib/card-issuer";
import type { IssuerClosureSettings } from "@/types/card-issuer";

function settings(): IssuerClosureSettings {
  return {
    autoApplyFromWebhook: true,
    copy: {
      ISSUER_ACCOUNT_CLOSED: { reason: "Closed", detail: "Closed detail" },
      ISSUER_ACCOUNT_RESTRICTED: {
        reason: "Restricted",
        detail: "Restricted detail",
      },
    },
  };
}

describe("issuerClosureSettingsEdit", () => {
  it("is empty when nothing changed, trimming whitespace", () => {
    const draft = settings();
    draft.copy.ISSUER_ACCOUNT_CLOSED.reason = "  Closed ";
    const edit = issuerClosureSettingsEdit(settings(), draft);
    expect(edit).toEqual({});
    expect(isEmptyIssuerEdit(edit)).toBe(true);
  });

  it("sends only the switch and wording that changed", () => {
    const draft = settings();
    draft.autoApplyFromWebhook = false;
    draft.copy.ISSUER_ACCOUNT_RESTRICTED.detail = "New detail";
    draft.copy.ISSUER_ACCOUNT_CLOSED.reason = "";
    const edit = issuerClosureSettingsEdit(settings(), draft);
    expect(edit).toEqual({
      autoApplyFromWebhook: false,
      copy: {
        ISSUER_ACCOUNT_CLOSED: { reason: "" },
        ISSUER_ACCOUNT_RESTRICTED: { detail: "New detail" },
      },
    });
    expect(isEmptyIssuerEdit(edit)).toBe(false);
  });
});

describe("issuer labels", () => {
  it("names fields and wording keys, and passes unknown ones through", () => {
    expect(issuerFieldLabel("issuerClosedAt")).toBe("Closed by issuer at");
    expect(issuerFieldLabel("copy.ISSUER_ACCOUNT_CLOSED.detail")).toBe(
      "Account closed by the card partner — detail",
    );
    expect(issuerFieldLabel("somethingNew")).toBe("somethingNew");
  });

  it("describes each account state", () => {
    expect(describeIssuerState("closed")).toMatch(/Closed by Wirex/);
    expect(describeIssuerState(null)).toMatch(/could not be read/);
  });
});
