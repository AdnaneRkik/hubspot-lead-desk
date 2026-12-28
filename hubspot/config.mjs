// The board. The free plan has one pipeline, so its first stages get the names of the lead desk.
export const STAGES = { person: ["appointmentscheduled", "Needs a person"], check: ["qualifiedtobuy", "Check the reply"], approved: ["presentationscheduled", "Reply approved"], sent: ["decisionmakerboughtin", "Reply sent"], quote: ["contractsent", "Quote sent"] };
export const stage = (name) => STAGES[name][0];
// With the EU privacy setting on, HubSpot refuses a contact without a legal basis. Which one is right is for the company to decide.
export const LEGAL_BASIS = process.env.HUBSPOT_LEGAL_BASIS || "Legitimate interest – prospect/lead";
export const OWNER = process.env.HUBSPOT_OWNER; // id of the user who gets the tasks
export const DEAL_FIELDS = [
  { name: "enquiry_id", label: "Enquiry number", type: "string", fieldType: "text", hasUniqueValue: true },
  { name: "lead_points", label: "Lead points", type: "number", fieldType: "number" },
  { name: "lead_level", label: "Lead level", type: "enumeration", fieldType: "select", options: ["High", "Medium", "Low"].map((x, i) => ({ label: x, value: x, displayOrder: i, hidden: false })) },
  { name: "lead_reasons", label: "Why these points", type: "string", fieldType: "textarea" },
  { name: "person_reason", label: "Why a person has to look", type: "string", fieldType: "textarea" },
  { name: "reply_draft", label: "Reply (edit here, then move the card)", type: "string", fieldType: "textarea" },
  { name: "reply_sent_at", label: "Reply sent at", type: "datetime", fieldType: "date" },
];
