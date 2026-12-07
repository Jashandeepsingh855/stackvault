import test from "node:test";
import assert from "node:assert/strict";
import {
  computeLineTotal,
  computeInvoiceTotals,
  computePaymentSummary,
  computeServicePendingSummary,
  derivePrimaryServiceCategory,
  buildUpiPaymentUri,
  computeMonthlySalesBreakdown,
  formatInr,
  formatInvoiceMoney,
  formatInvoiceDate,
  createEmptyInvoice,
  getInvoiceCurrency,
  getInvoicePaymentTerms,
  getInvoiceTaxLabel,
  withInvoiceMetaSnapshot,
  inferServiceCategory,
  mergeBillingProfile,
  EMPTY_BILLING_PROFILE,
} from "./billing.ts";

test("computeLineTotal multiplies quantity and rate safely", () => {
  assert.equal(computeLineTotal(2, 5000), 10000);
  assert.equal(computeLineTotal(-1, 5000), 0);
});

test("computeInvoiceTotals calculates subtotal, discount, GST, and total", () => {
  const items = [
    { quantity: 1, unit_rate: 45000 },
    { quantity: 1, unit_rate: 8000 },
    { quantity: 2, unit_rate: 5000 },
  ];
  const withGst = computeInvoiceTotals(items, true, 18, 0);
  assert.equal(withGst.subtotal, 63000);
  assert.equal(withGst.tax_amount, 11340);
  assert.equal(withGst.total_amount, 74340);

  const withoutGst = computeInvoiceTotals(items, false, 18, 3000);
  assert.equal(withoutGst.subtotal, 63000);
  assert.equal(withoutGst.tax_amount, 0);
  assert.equal(withoutGst.total_amount, 60000);
});

test("computePaymentSummary tracks advance, balance due, and payment status", () => {
  const adv = computePaymentSummary(1000, 500);
  assert.equal(adv.advance_amount, 500);
  assert.equal(adv.balance_due, 500);
  assert.equal(adv.payment_status, "advance_paid");

  const paid = computePaymentSummary(1000, 1200);
  assert.equal(paid.advance_amount, 1000);
  assert.equal(paid.balance_due, 0);
  assert.equal(paid.payment_status, "paid");
});

test("derivePrimaryServiceCategory detects single vs mixed services", () => {
  assert.equal(
    derivePrimaryServiceCategory([
      { description: "Reel edit", service_category: "video_editing", unit_rate: 5000 },
    ]),
    "video_editing"
  );
  assert.equal(
    derivePrimaryServiceCategory([
      { description: "Reel edit", service_category: "video_editing", unit_rate: 5000 },
      { description: "Menu", service_category: "web_menu", unit_rate: 8000 },
    ]),
    "mixed"
  );
});

test("buildUpiPaymentUri constructs valid upi://pay links for non-zero due", () => {
  const uri = buildUpiPaymentUri({
    upiId: "agency@upi",
    payeeName: "Creative Studio",
    amount: 500,
    invoiceNumber: "INV-2026-101",
  });
  assert.ok(uri?.startsWith("upi://pay?pa=agency%40upi"));
  assert.ok(uri?.includes("am=500.00"));
  assert.equal(
    buildUpiPaymentUri({
      upiId: "agency@upi",
      payeeName: "Creative Studio",
      amount: 0,
      invoiceNumber: "INV-2026-101",
    }),
    null
  );
});

test("computeMonthlySalesBreakdown aggregates monthly totals and per-service earnings", () => {
  const inv1 = {
    ...createEmptyInvoice(undefined, "INV-1"),
    issue_date: "2026-12-01",
    primary_service_category: "mixed" as const,
    total_amount: 10000,
    advance_amount: 4000,
    balance_due: 6000,
    payment_status: "advance_paid" as const,
    items: [
      {
        sort_order: 0,
        description: "Video",
        service_category: "video_editing" as const,
        quantity: 1,
        unit_rate: 6000,
        line_total: 6000,
      },
      {
        sort_order: 1,
        description: "QR Pack",
        service_category: "qr_nfc" as const,
        quantity: 1,
        unit_rate: 4000,
        line_total: 4000,
      },
    ],
  };
  const breakdown = computeMonthlySalesBreakdown([inv1]);
  assert.equal(breakdown.length, 1);
  assert.equal(breakdown[0].totalBilled, 10000);
  assert.equal(breakdown[0].collectedAmount, 4000);
  assert.equal(breakdown[0].balanceDue, 6000);
  assert.equal(breakdown[0].byCategory.video_editing, 6000);
  assert.equal(breakdown[0].byCategory.qr_nfc, 4000);
  assert.equal(breakdown[0].mixedBilled, 10000);
});

test("computeServicePendingSummary tracks active jobs and earliest upcoming delivery date", () => {
  const invA = {
    ...createEmptyInvoice(undefined, "INV-A"),
    primary_service_category: "video_editing" as const,
    delivery_date: "2026-12-10",
    balance_due: 2500,
    delivery_status: "in_progress" as const,
  };
  const invB = {
    ...createEmptyInvoice(undefined, "INV-B"),
    primary_service_category: "video_editing" as const,
    delivery_date: "2026-12-05",
    balance_due: 1500,
    delivery_status: "pending" as const,
  };
  const summary = computeServicePendingSummary([invA, invB]);
  assert.equal(summary.video_editing.activeCount, 2);
  assert.equal(summary.video_editing.pendingBalance, 4000);
  assert.equal(summary.video_editing.nextDeliveryDate, "2026-12-05");
});

test("inferServiceCategory detects service types from plain descriptions", () => {
  assert.equal(inferServiceCategory("Instagram Reel Edit (30s)"), "video_editing");
  assert.equal(inferServiceCategory("Restaurant Website & Menu"), "web_menu");
  assert.equal(inferServiceCategory("NFC Google Review Standee"), "qr_nfc");
  assert.equal(inferServiceCategory("Custom Consultation", "other"), "other");
});

test("mergeBillingProfile keeps saved default upi_id when invoice snapshot has none", () => {
  const saved = { ...EMPTY_BILLING_PROFILE, brand_name: "Studio Alpha", upi_id: "alpha@okaxis" };
  const merged = mergeBillingProfile(saved, { ...EMPTY_BILLING_PROFILE, brand_name: "Legacy", upi_id: "" });
  assert.equal(merged.upi_id, "alpha@okaxis");
  assert.equal(merged.brand_name, "Studio Alpha");
});

test("formatInr and formatInvoiceDate format cleanly", () => {
  assert.equal(formatInr(74340), "₹74,340");
  assert.equal(formatInvoiceMoney(150000, "LKR"), "LKR 150,000");
  assert.equal(formatInvoiceMoney(2400, "USD"), "$2,400");
  assert.equal(formatInvoiceDate("2026-12-02"), "02 Dec 2026");
});

test("official invoice metadata round-trips cleanly via brand_snapshot", () => {
  const base = createEmptyInvoice(EMPTY_BILLING_PROFILE, "INV-2026-888");
  assert.equal(base.template_id, "official-studio");
  const inv = {
    ...base,
    currency: "LKR" as const,
    payment_terms: "Net 14 Days",
    tax_label: "Tax",
  };
  const snapshot = withInvoiceMetaSnapshot(inv, EMPTY_BILLING_PROFILE);
  assert.equal(getInvoiceCurrency({ brand_snapshot: snapshot }), "LKR");
  assert.equal(getInvoicePaymentTerms({ brand_snapshot: snapshot }), "Net 14 Days");
  assert.equal(getInvoiceTaxLabel({ brand_snapshot: snapshot }), "Tax");
});
