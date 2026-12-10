export type Light = "green" | "yellow" | "red";

export type Profile = {
  id: string;
  role: "senior" | "guardian";
  full_name: string;
  phone: string | null;
  is_volunteer: boolean;
  volunteer_radius_m: number;
  invite_code: string | null;
  checkin_interval_minutes: number;
  escalation_minutes: number;
  last_check_in_at: string;
  status: Light;
  location: unknown | null;
  music_time: string;
};

export type Alert = {
  id: number;
  senior_id: string;
  level: "yellow" | "red";
  status: "open" | "acknowledged" | "resolved";
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  resolved_at: string | null;
  created_at: string;
};

export type AlertRecipient = {
  alert_id: number;
  user_id: string;
  reason: "family" | "neighbor" | "volunteer";
  created_at: string;
};

export type Message = {
  id: number;
  senior_id: string;
  sender_id: string;
  body: string;
  video_id: string | null;
  created_at: string;
};

export type CheckIn = {
  id: number;
  senior_id: string;
  note: string | null;
  created_at: string;
};
