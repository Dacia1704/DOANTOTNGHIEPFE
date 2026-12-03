export interface PublicLandlordStats {
  totalProperties: number;
  totalListings: number;
  totalAvailableRooms: number;
  totalViews: number;
  contactReveals: number;
  averageRating: number;
  totalReviews: number;
  replyRate: number | null;
  ratingDistribution: Record<number, number>;
}

export interface PublicLandlordProfile {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  joinedAt: Date | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  hasPhone: boolean;
  hasEmail: boolean;
  stats: PublicLandlordStats;
}

export interface LandlordContactReveal {
  phone: string | null;
  email: string | null;
  contactReveals: number;
}
