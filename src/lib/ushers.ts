/** Maximum number of usher (door scanner) accounts an admin can grant. */
export const USHER_LIMIT = 4;

export interface UsherRow {
  id: string;
  email: string;
  fullName: string;
  createdAt: string;
  lastSignInAt: string | null;
  confirmed: boolean;
}
