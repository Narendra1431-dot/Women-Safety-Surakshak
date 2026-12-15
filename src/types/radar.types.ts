export type MeshTransportStatus =
  | 'active'
  | 'starting'
  | 'ready'
  | 'disabled'
  | 'permission_denied'
  | 'unsupported';

export type MeshTransportKind = 'ble' | 'wifi_aware' | 'online';

export type PeerConnectionStatus =
  | 'discovered'
  | 'requested'
  | 'awaiting_consent'
  | 'connected'
  | 'declined';

export type RadarScanState = 'idle' | 'scanning' | 'error';

export type MeshAckStatus =
  | 'idle'
  | 'pending'
  | 'delivered'
  | 'no_peer_ack'
  | 'failed'
  | 'cancelled';

export type RadarDeviceCategory = 'surakshak_user' | 'normal_bluetooth';

export interface RadarParticipant {
  participantId: string;
  deviceCategory?: RadarDeviceCategory;
  signalRssi: number;
  signalStrengthLabel: 'strong' | 'medium' | 'weak';
  approxMeters: number | null;
  transport: MeshTransportKind;
  connectionStatus: PeerConnectionStatus;
  consentApproved: boolean;
  hopCount: number;
  bearingDegrees: number;
  lastSeenAt: number;
}

export interface MeshEmergencyRecord {
  alertId: string;
  message: string;
  sharedLocation: boolean;
  latitude: number | null;
  longitude: number | null;
  ackStatus: MeshAckStatus;
  dispatchedPeers: number;
  ackCount: number;
  onlineDispatched: boolean;
  smsRecipientsSent: number;
  encryptedEnvelopeCiphertext?: string;
  createdAt: number;
}

export interface MeshPacketEnvelope {
  packetId: string;
  senderId: string;
  nonce: string;
  hopCount: number;
  maxHops: number;
  expiresAt: number;
  ciphertext: string;
  iv: string;
  signature: string;
}
