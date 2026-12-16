export const inquiryTypes = {
  general: "General Inquiry",
  consulting: "AI / ML Consulting",
  technical: "Technical Collaboration",
  research: "Research Collaboration",
  job: "Job Opportunity",
  teaching: "Teaching and Mentoring",
  speaking: "Speaking Invitation",
  other: "Other",
} as const;

export type InquiryType = keyof typeof inquiryTypes;
export type ContactMessage = {
  name: string;
  email: string;
  organization: string;
  inquiry: InquiryType;
  subject: string;
  timeline: string;
  message: string;
};

export const fieldLimits = {
  name: 100,
  email: 254,
  organization: 120,
  subject: 140,
  timeline: 120,
  message: 2500,
} as const;

type Field = keyof ContactMessage;
type Fields = Partial<Record<Field, string>>;
type Validation =
  | { errors: Fields; message?: never }
  | { errors?: never; message: ContactMessage };

export function isInquiryType(value: string): value is InquiryType {
  return Object.hasOwn(inquiryTypes, value);
}

export function validateMessage(raw: Fields): Validation {
  const field = (key: Field) => (raw[key] ?? "").trim();
  const inquiry = field("inquiry");
  const message = {
    name: field("name"),
    email: field("email"),
    organization: field("organization"),
    inquiry,
    subject: field("subject"),
    timeline: inquiry === "consulting" ? field("timeline") : "",
    message: field("message"),
  };
  const errors: Fields = {};
  for (const [key, limit] of Object.entries(fieldLimits) as [
    keyof typeof fieldLimits,
    number,
  ][]) {
    const value =
      key === "timeline" && inquiry !== "consulting" ? "" : (raw[key] ?? "");
    const invalid = [...value].some((character) => {
      const code = character.charCodeAt(0);
      return (
        (code < 32 || code === 127) &&
        !(key === "message" && "\t\r\n".includes(character))
      );
    });
    if (invalid) errors[key] = "Remove invalid control characters.";
    else if (value.length > limit)
      errors[key] = `Use ${limit} characters or fewer.`;
  }

  if (!errors.name && !message.name) errors.name = "Enter your full name.";
  if (
    !errors.email &&
    !/^[^\s@<>(),;:\x22\x5c]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/i.test(
      message.email,
    )
  )
    errors.email = "Enter a valid email address.";
  if (!errors.subject && !message.subject) errors.subject = "Enter a subject.";
  if (!errors.message && !message.message)
    errors.message = "Enter your message.";

  if (!isInquiryType(inquiry)) {
    errors.inquiry = "Choose an inquiry type.";
    return { errors };
  }
  if (Object.keys(errors).length) return { errors };
  return { message: { ...message, inquiry } };
}

export function emailDraft(recipient: string, message: ContactMessage) {
  const lines = [
    `Full name: ${message.name}`,
    `Reply email: ${message.email}`,
    ...[message.organization && `Organization: ${message.organization}`].filter(
      Boolean,
    ),
    `Inquiry type: ${inquiryTypes[message.inquiry]}`,
    ...[message.timeline && `Project timeline: ${message.timeline}`].filter(
      Boolean,
    ),
    "",
    message.message,
  ];
  const encode = (value: string) => encodeURIComponent(value.toWellFormed());
  const body = lines.join("\n").replace(/\r\n?|\n/g, "\r\n");
  return `mailto:${recipient}?subject=${encode(message.subject)}&body=${encode(body)}`;
}
