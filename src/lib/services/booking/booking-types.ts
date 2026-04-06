export interface BookingEmailResult {
  success: boolean;
  message: string;
  error?: string;
}

export interface BookingPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  type: string;
}
