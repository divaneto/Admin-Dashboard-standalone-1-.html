// Field schemas for the 8 project-record types, per SPEC.md's "Observed
// forms" section. `column` must always come from this fixed, trusted list —
// never pass a user-supplied string through as a SQL identifier.

export type FieldType = "text" | "textarea" | "date" | "number" | "select" | "file";

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  options?: string[];
  default?: string;
  required?: boolean;
}

export interface RecordTypeDef {
  key: string;
  table: string;
  label: string;
  titleField: string; // which field is the "title" shown in history lists
  contentField: string; // the long free-text field shown in the hover tooltip over the title
  fields: FieldDef[];
  hasAttachment: boolean;
}

export const RECORD_TYPES: Record<string, RecordTypeDef> = {
  enquiry: {
    key: "enquiry",
    table: "enquiries",
    label: "Enquiry",
    titleField: "title",
    contentField: "scope_requirements",
    hasAttachment: false,
    fields: [
      { name: "title", label: "Enquiry title", type: "text", required: true },
      { name: "status", label: "Status", type: "select", options: ["New", "Quoted", "Won", "Lost"], default: "New" },
      { name: "received_date", label: "Received date", type: "date" },
      { name: "source", label: "Source", type: "text" },
      { name: "estimated_value", label: "Estimated value (€)", type: "number" },
      { name: "scope_requirements", label: "Scope / requirements", type: "textarea" },
    ],
  },
  quotation: {
    key: "quotation",
    table: "quotations",
    label: "Quotation",
    titleField: "title",
    contentField: "scope_exclusions_terms",
    hasAttachment: true,
    fields: [
      { name: "title", label: "Quotation reference / title", type: "text", required: true },
      { name: "status", label: "Status", type: "select", options: ["Draft", "Sent", "Accepted", "Rejected"], default: "Draft" },
      { name: "quotation_value", label: "Quotation value (€)", type: "number" },
      { name: "sent_date", label: "Sent / issued date", type: "date" },
      { name: "valid_until", label: "Valid until", type: "date" },
      { name: "scope_exclusions_terms", label: "Scope, exclusions and terms", type: "textarea" },
    ],
  },
  variation: {
    key: "variation",
    table: "variations",
    label: "Variation",
    titleField: "title",
    contentField: "scope_measurements_decision",
    hasAttachment: false,
    fields: [
      { name: "title", label: "Variation reference / title", type: "text", required: true },
      { name: "approval_status", label: "Approval status", type: "select", options: ["Pending", "Approved", "Rejected"], default: "Pending" },
      { name: "variation_value", label: "Variation value (€)", type: "number" },
      { name: "submitted_date", label: "Submitted date", type: "date" },
      { name: "approval_reference", label: "Approval reference / approved by", type: "text" },
      { name: "scope_measurements_decision", label: "Scope, measurements and decision", type: "textarea" },
    ],
  },
  stage_payment: {
    key: "stage_payment",
    table: "stage_payments",
    label: "Stage payment",
    titleField: "payment_stage",
    contentField: "invoice_reference",
    hasAttachment: true,
    fields: [
      { name: "payment_stage", label: "Payment stage / invoice reference", type: "text", required: true },
      { name: "status", label: "Status", type: "select", options: ["Planned", "Invoiced", "Paid"], default: "Planned" },
      { name: "stage_amount", label: "Stage amount (€)", type: "number", default: "0" },
      { name: "amount_received", label: "Amount received (€)", type: "number", default: "0" },
      { name: "due_date", label: "Due date", type: "date" },
      { name: "last_payment_received_date", label: "Last payment received", type: "date" },
      { name: "invoice_reference", label: "Invoice reference, terms and notes", type: "textarea" },
    ],
  },
  task: {
    key: "task",
    table: "tasks",
    label: "Task",
    titleField: "title",
    contentField: "notes",
    hasAttachment: false,
    fields: [
      { name: "title", label: "Task / next action", type: "text", required: true },
      { name: "status", label: "Status", type: "select", options: ["Open", "In progress", "Done"], default: "Open" },
      { name: "due_date", label: "Due date", type: "date" },
      { name: "assigned_to", label: "Assigned to", type: "text" },
      { name: "notes", label: "Task notes", type: "textarea" },
    ],
  },
  document: {
    key: "document",
    table: "documents",
    label: "Document",
    titleField: "title",
    contentField: "notes_content",
    hasAttachment: true,
    fields: [
      { name: "title", label: "Document title", type: "text", required: true },
      { name: "doc_type", label: "Document type", type: "select", options: ["Drawing", "Contract", "Spec", "Other"], default: "Drawing" },
      { name: "doc_date", label: "Document date", type: "date" },
      { name: "revision_reference", label: "Revision / reference", type: "text" },
      { name: "notes_content", label: "Document notes or content", type: "textarea" },
    ],
  },
  site_photo: {
    key: "site_photo",
    table: "site_photos",
    label: "Site photo",
    titleField: "title",
    contentField: "location_caption",
    hasAttachment: true,
    fields: [
      { name: "title", label: "Photo title", type: "text", required: true },
      { name: "taken_on", label: "Taken on", type: "date" },
      { name: "location_caption", label: "Location and caption", type: "textarea" },
    ],
  },
  communication: {
    key: "communication",
    table: "communications",
    label: "Communication",
    titleField: "subject",
    contentField: "message_minutes_decision",
    hasAttachment: true,
    fields: [
      { name: "subject", label: "Subject", type: "text", required: true },
      { name: "channel", label: "Channel", type: "select", options: ["Email", "Phone", "Meeting", "Site visit"], default: "Email" },
      { name: "comm_date", label: "Communication date", type: "date" },
      { name: "participants", label: "Participants", type: "text" },
      { name: "message_minutes_decision", label: "Message / minutes / decision", type: "textarea" },
    ],
  },
};

export const RECORD_TYPE_ORDER = [
  "enquiry",
  "quotation",
  "variation",
  "stage_payment",
  "task",
  "document",
  "site_photo",
  "communication",
];

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024; // 25 MB per SPEC.md
