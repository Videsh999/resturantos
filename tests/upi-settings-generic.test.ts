import assert from "node:assert/strict";
import test from "node:test";
import { resolveRestaurantUpiSettings, resolveStaticMerchantQrUrl } from "../lib/upi-payment";

test("static merchant QR never infers from restaurant name", () => {
  assert.equal(resolveStaticMerchantQrUrl(undefined), undefined);
  assert.equal(resolveStaticMerchantQrUrl(""), undefined);
  assert.equal(resolveStaticMerchantQrUrl(" https://cdn.example/qr.png "), "https://cdn.example/qr.png");
});

test("UPI display settings require explicit enable + target for any restaurant", () => {
  const disabled = resolveRestaurantUpiSettings({
    name: "Triparna Kitchen",
    billing: { upiId: "9133110805@okbizaxis" },
  });
  assert.equal(disabled.enabled, false);

  const enabled = resolveRestaurantUpiSettings({
    name: "Any Kitchen",
    billing: {
      upiEnabled: true,
      upiId: "merchant@bank",
      upiPayeeName: "Any Kitchen",
      upiBankName: "HDFC",
      upiAccountName: "Any Kitchen LLP",
      upiDetailsNote: "Current account",
    },
  });
  assert.equal(enabled.enabled, true);
  assert.equal(enabled.upiId, "merchant@bank");
  assert.equal(enabled.bankName, "HDFC");
  assert.equal(enabled.accountName, "Any Kitchen LLP");
  assert.equal(enabled.detailsNote, "Current account");

  const qrOnly = resolveRestaurantUpiSettings({
    name: "Club House",
    billing: {
      upiEnabled: true,
      upiStaticQrUrl: "https://cdn.example/club-qr.png",
    },
  });
  assert.equal(qrOnly.enabled, true);
  assert.equal(qrOnly.staticQrUrl, "https://cdn.example/club-qr.png");
  assert.equal(qrOnly.payeeName, "Club House");
});

test("enabled without UPI ID or QR stays off", () => {
  const empty = resolveRestaurantUpiSettings({
    name: "Demo",
    billing: { upiEnabled: true },
  });
  assert.equal(empty.enabled, false);
});
