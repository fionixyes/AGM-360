import { User } from "firebase/auth";

export interface RepUser {
  name: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  lastLogin: string;
}

export interface Supervisor {
  name: string;
  email: string;
  signature?: string;
}

export interface HighRefundAlert {
  id: string;
  repName: string;
  amount: string;
  time: string;
  message: string;
  status: string;
  reviewedBy: string;
  reviewDate: string;
  notes: string;
}

export interface RosterSlot {
  time: string;
  Monday: string;
  Tuesday: string;
  Wednesday: string;
  Thursday: string;
  Friday: string;
  Saturday: string;
  Sunday: string;
  isStartOfBlock?: { [key: string]: boolean };
  [key: string]: any;
}

export interface CalcRow {
  id: string;
  order: string;
  amount: string;
  months: string;
  trialFee: string;
  isTrialOnly: boolean;
}

export interface Attachment {
  name: string;
  mimeType: string;
  data: string; // Base64 encoding
  size: number;
}
