import assert from "node:assert/strict";
import test from "node:test";
import { URL } from "node:url";
import { getSiteOrigin, productionOrigin } from "../../src/data/site-origin.ts";
import { emailDraft, validateMessage } from "../../src/lib/contact/message.ts";
import {
  formspreeEndpoint,
  sendContactMessage,
} from "../../src/lib/contact/transport.ts";

const { Response } = globalThis;
const valid = {
  name: " QA Sender ",
  email: "sender@example.invalid",
  inquiry: "consulting",
  timeline: "Two months",
  subject: "An AI & research inquiry",
  message: "One line\nAnother line",
};

test("validates required fields, inquiry types, maximum lengths and email header characters", () => {
  const { errors } = validateMessage({
    name: " ",
    email: "person@example.invalid\r\nBcc: hidden@example.invalid",
    inquiry: "constructor",
    subject: "a".repeat(141),
    message: " ",
  });
  assert.deepEqual(Object.keys(errors).sort(), [
    "email",
    "inquiry",
    "message",
    "name",
    "subject",
  ]);
  assert.ok(
    validateMessage({ ...valid, subject: "Subject\nBcc: injected" }).errors
      .subject,
  );
  assert.ok(
    validateMessage({ ...valid, email: "bad@@example.invalid" }).errors.email,
  );
  assert.ok(
    validateMessage({ ...valid, message: "a".repeat(2501) }).errors.message,
  );
  assert.equal(validateMessage(valid).message.name, "QA Sender");
  assert.equal(validateMessage(valid).message.timeline, "Two months");
  assert.equal(
    validateMessage({ ...valid, inquiry: "research" }).message.timeline,
    "",
  );
});

test("encodes email drafts with fixed recipients and only subject and body parameters", () => {
  const recipient = "recipient@example.invalid";
  const { message } = validateMessage({
    ...valid,
    subject: "Question?cc=injected@example.org & research",
    message: "<img src=x>\nBcc: another@example.org",
  });
  const uri = new URL(emailDraft(recipient, message));
  assert.equal(uri.pathname, recipient);
  assert.deepEqual([...uri.searchParams.keys()], ["subject", "body"]);
  assert.equal(uri.searchParams.get("subject"), message.subject);
  assert.match(
    uri.searchParams.get("body"),
    /Project timeline: Two months\r\n/,
  );
  assert.match(
    uri.searchParams.get("body"),
    /<img src=x>\r\nBcc: another@example.org$/,
  );
  assert.ok(!uri.href.includes("<img"));
});

test("contact transport maps a mock acceptance, validation failure, rate limit and uncertainty", async () => {
  const endpoint = formspreeEndpoint("testform01");
  const { message } = validateMessage(valid);
  assert.equal(formspreeEndpoint(), "");
  assert.throws(() => formspreeEndpoint("https://example.invalid/fake"));
  assert.equal(
    await sendContactMessage(
      endpoint,
      message,
      async (url, { method, body, headers, credentials, redirect }) => {
        assert.equal(url, "https://formspree.io/f/testform01");
        assert.equal(method, "POST");
        assert.equal(headers.Accept, "application/json");
        assert.equal(credentials, "omit");
        assert.equal(redirect, "error");
        assert.equal(body.get("email"), valid.email);
        assert.equal(body.get("_gotcha"), "");
        assert.equal(body.get("inquiry"), "AI / ML Consulting");
        return Response.json({ next: "/thanks" });
      },
    ),
    "accepted",
  );
  for (const [response, status] of [
    [
      Response.json(
        { errors: [{ message: "<img onerror=alert(1)>" }] },
        { status: 422 },
      ),
      "rejected",
    ],
    [Response.json({}, { status: 429 }), "busy"],
    [Response.json({}, { status: 503 }), "unconfirmed"],
    [Response.json({ ok: false }), "unconfirmed"],
    [new Response("proxy response"), "unconfirmed"],
  ]) {
    assert.equal(
      await sendContactMessage(endpoint, message, async () => response),
      status,
    );
  }
  assert.equal(
    await sendContactMessage(endpoint, message, async () => {
      throw new Error("Offline");
    }),
    "unconfirmed",
  );
});

test("site origin permits HTTPS root domains only", () => {
  assert.equal(getSiteOrigin(productionOrigin), productionOrigin);
  assert.equal(getSiteOrigin("https://ebimsv.com/"), "https://ebimsv.com");
  for (const invalid of [
    "http://ebimsv.com",
    "https://ebimsv.com/more",
    "https://ebimsv.com/?mode=test",
    "https://ebimsv.com/#fragment",
    "https://user:pw@ebimsv.com/",
    "https://ebimsv.com:4321",
    "ebimsv.com",
    "",
  ])
    assert.throws(() => getSiteOrigin(invalid), /SITE_URL/);
});
