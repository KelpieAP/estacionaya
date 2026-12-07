export type TicketStatus = 'unpaid' | 'pending' | 'paid' | 'exited';
export type PeyMethod = 'pn' | 'qr';

export interface ParkingTicket {
  id: string;
  lotId: string;
  folio: string;
  plate: string;
  vehicleLabel: string;
  levelLabel: string;
  entryMinutesAgo: number;
  feeMxn: number;
  chargedAmountMxn: number | null;
  isDemoPesoMode: boolean;
  status: TicketStatus;
  peyMethod: PeyMethod | null;
  peyTransactionId: string | null;
  peyCodiId: string | null;
  peyQrId: string | null;
  peyQrDataUrl: string | null;
  phoneNumber: string | null;
  numRef: string | null;
  exitCode: string | null;
  exitQrDataUrl: string | null;
  graceExpiresAt: string | null;
  webhookDeliveries: number;
  idempotencyBlocked: number;
  paidAt: string | null;
  createdAt: string;
}

export interface ParkingLotDashboard {
  id: string;
  name: string;
  city: string;
  ratePerHourMxn: number;
  graceMinutes: number;
  tickets: ParkingTicket[];
  totalCollectedMxn: number;
  paidCount: number;
  activeCount: number;
  savedCommissionMxn: number;
}

export interface SystemConfigStatus {
  peyMode: 'production' | 'sandbox';
  hasWebhookSecret: boolean;
  publicBaseUrl: string;
  webhookEndpoint: string;
  githubRepoUrl?: string;
}
