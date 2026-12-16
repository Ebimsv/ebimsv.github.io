import { inquiryTypes, type ContactMessage } from "./message.ts";

export function formspreeEndpoint(id?: string) {
  if (!id) return "";
  if (!/^[a-z0-9]{6,32}$/.test(id))
    throw new Error(
      "CONTACT_FORMSPREE_ID must be a public Formspree form identifier.",
    );
  return `https://formspree.io/f/${id}`;
}

export async function sendContactMessage(
  endpoint: string,
  message: ContactMessage,
  request = fetch,
): Promise<"accepted" | "rejected" | "busy" | "unconfirmed"> {
  try {
    const fields = {
      ...message,
      inquiry: inquiryTypes[message.inquiry],
      _gotcha: "",
    };
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    const response = await request(endpoint, {
      method: "POST",
      headers: { Accept: "application/json" },
      body,
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 429) return "busy";
    if (response.status >= 500) return "unconfirmed";
    if (!response.ok) return "rejected";
    const result = await response.json();
    return result &&
      typeof result === "object" &&
      !Array.isArray(result) &&
      result.ok !== false &&
      !result.errors &&
      !result.error
      ? "accepted"
      : "unconfirmed";
  } catch {
    return "unconfirmed";
  }
}
