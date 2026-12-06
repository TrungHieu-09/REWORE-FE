export const API_BASE_URL =
  process.env.NEXT_PUBLIC_REWORE_API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3001";

export const AUTH_TOKEN_KEY = "rewore_token";
export const AUTH_FLAG_KEY = "rewore_authed";
export const AUTH_USER_KEY = "rewore_user";
export const PENDING_OTP_EMAIL_KEY = "rewore_pending_otp_email";

export function apiAssetUrl(value?: string | null, fallback = "") {
  if (!value) return fallback;
  if (/^(https?:|data:|blob:)/i.test(value)) return value;

  const normalizedPath = value.startsWith("/") ? value : `/${value}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export type Role = "BUYER" | "SELLER" | "ADMIN";
export type ProductStatus = "ACTIVE" | "SOLD" | "AUCTION" | "INACTIVE" | "HIDDEN" | "REMOVED" | "PENDING_REVIEW" | "REJECTED";
export type ProductAvailabilityStatus = "upcoming_drop" | "available" | "held" | "sold";
export type ProductCondition = "NEW" | "LIKE_NEW" | "GOOD" | "FAIR" | "POOR";
export type AuctionStatus = "UPCOMING" | "LIVE" | "ENDED" | "CANCELLED";
export type SellerApplicationStatus =
  | "PENDING"
  | "PENDING_VERIFICATION"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";
export type SellerStatus =
  | "NONE"
  | "PENDING"
  | "PENDING_VERIFICATION"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";
export type ReportStatus = "OPEN" | "RESOLVED" | "DISMISSED";
export type PaymentStatus = "UNPAID" | "PAID" | "REFUNDED";
export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PAID"
  | "SHIPPED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED"
  | "REFUNDED";

export type ApiMeta = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type ApiListResponse<T> = {
  success: true;
  data: T[];
  meta: ApiMeta;
};

export type ApiItemResponse<T> = {
  success: true;
  data: T;
};

export type ApiErrorResponse = {
  success: false;
  message: string;
  code?: string;
  required?: number;
  available?: number;
  shortfall?: number;
  alreadyHeld?: number;
  totalRequired?: number;
  errors?: Record<string, string[]>;
  stack?: string;
  requiresOtp?: boolean;
  requiresRegister?: boolean;
  email?: string;
  retryAfter?: number;
};

export type User = {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
  bio: string | null;
  phone: string | null;
  address: string | null;
  role: Role;
  reputation: number;
  totalSales: number;
  totalBids: number;
  isVerified: boolean;
  isBanned?: boolean;
  bannedReason?: string | null;
  bannedAt?: string | null;
  sellerStatus?: SellerStatus;
  sellerShopName?: string | null;
  sellerSubscriptionPlan?: "FREE" | "PREMIUM";
  sellerRawSubscriptionPlan?: "FREE" | "PREMIUM";
  sellerSubscriptionExpiresAt?: string | null;
  sellerSubscriptionIsExpired?: boolean;
  sellerStaffAccess?: {
    sellerId: string;
    shopName: string;
    permissions: string[];
  } | null;
  sellerApprovedAt?: string | null;
  sellerSuspendedReason?: string | null;
  sellerProfile?: {
    id: string;
    shopName: string;
    shop_name?: string;
    idCardFrontUrl?: string | null;
    idCardBackUrl?: string | null;
    selfieUrl?: string | null;
    id_card_front_url?: string | null;
    id_card_back_url?: string | null;
    selfie_url?: string | null;
    status: SellerApplicationStatus;
    subscriptionPlan?: "FREE" | "PREMIUM";
    subscriptionExpiresAt?: string | null;
    pickupAddress?: string | null;
    bankName?: string | null;
    bankAccountName?: string | null;
    createdAt?: string;
  } | null;
  createdAt: string;
};

export type SellerPublic = Pick<User, "id" | "name"> &
  Partial<Pick<User, "email" | "avatar" | "reputation" | "isVerified" | "role" | "sellerProfile" | "sellerStatus">> & {
    shopName?: string | null;
    shop_name?: string | null;
  };

export function sellerDisplayName(seller?: SellerPublic | null, fallback = "REWORE Seller") {
  return (
    seller?.sellerProfile?.shopName ||
    seller?.sellerProfile?.shop_name ||
    seller?.shopName ||
    seller?.shop_name ||
    seller?.name ||
    fallback
  );
}

export type AuthUser = Partial<User> & {
  id: string;
  email: string;
  name: string;
  role?: Role;
};

export type AuthResponse = {
  success: true;
  token: string;
  user: AuthUser;
};

export type RegisterOtpResponse = {
  success: true;
  message: string;
  email?: string;
  requiresOtp: true;
};

export type ResendOtpResponse = {
  success: true;
  message: string;
};

export type MeResponse = {
  success: true;
  user: User;
};

export type Product = {
  id: string;
  reviewNote?: string | null;
  title: string;
  description: string;
  price: number;
  images: string[];
  category: string;
  condition: ProductCondition;
  status: ProductStatus;
  quantity?: number;
  availabilityStatus?: ProductAvailabilityStatus;
  brand: string | null;
  size: string | null;
  color: string | null;
  tags: string[];
  viewCount: number;
  sellerId: string;
  seller?: SellerPublic;
  _count?: {
    wishlistItems: number;
  };
  auction?: Auction | null;
  hold?: { expiresAt: string; heldByMe: boolean } | null;
  createdAt: string;
  updatedAt: string;
};

export type Auction = {
  id: string;
  productId: string;
  sellerId: string;
  startPrice: number;
  currentBid: number;
  minIncrement: number;
  startTime: string;
  endTime: string;
  status: AuctionStatus;
  winnerId: string | null;
  escrowUserId?: string | null;
  escrowAmount?: number;
  order?: {
    id: string;
    status: OrderStatus;
    paymentStatus?: PaymentStatus;
    totalPrice?: number;
    paidAt?: string | null;
    shippingAddress?: string | null;
    createdAt?: string;
  } | null;
  product?: Product;
  seller?: SellerPublic;
  bids?: Bid[];
  _count?: {
    bids: number;
  };
  createdAt: string;
  updatedAt: string;
};

export type Bid = {
  id: string;
  auctionId: string;
  bidderId: string;
  amount: number;
  isWinning: boolean;
  bidder?: Pick<User, "id" | "name" | "avatar">;
  auction?: Auction;
  createdAt: string;
};

export type Order = {
  id: string;
  buyerId: string;
  sellerId: string;
  productId: string | null;
  auctionId: string | null;
  totalPrice: number;
  shippingFee: number;
  paymentStatus?: PaymentStatus;
  status: OrderStatus;
  qrCodeRef?: string | null;
  shippingAddress: string | null;
  note: string | null;
  paidAt: string | null;
  buyerMarkedPaidAt?: string | null;
  shippedAt: string | null;
  deliveredAt: string | null;
  platformFeeRate?: number | null;
  platformFeeAmount?: number | null;
  sellerPayoutAmount?: number | null;
  payoutPaidAt?: string | null;
  buyer?: Pick<User, "id" | "name" | "avatar" | "email">;
  seller?: SellerPublic;
  product?: Pick<Product, "id" | "title" | "images" | "category" | "price" | "brand" | "size" | "status" | "availabilityStatus"> | null;
  auction?: Pick<Auction, "id" | "currentBid" | "endTime"> | null;
  createdAt: string;
  updatedAt: string;
  /** Có trong danh sách đơn của người mua: đã đánh giá chưa. */
  reviewed?: boolean;
};

export const REVIEW_TAGS = ["Đúng mô tả", "Chất liệu đẹp", "Đóng gói cẩn thận", "Giao hàng nhanh", "Shop thân thiện"] as const;
export type ReviewTag = (typeof REVIEW_TAGS)[number];

export type OrderReview = { id: string; orderId: string | null; rating: number; comment: string | null; createdAt: string };

export type ShopReviews = {
  average: number;
  count: number;
  items: { id: string; rating: number; comment: string | null; createdAt: string; reviewerName: string; reviewerAvatar: string | null }[];
};

export type WishlistItem = {
  id: string;
  userId: string;
  productId: string;
  product: Product;
  createdAt: string;
};

export type CartItem = {
  id: string;
  userId: string;
  productId: string;
  product: Product;
  isAvailable: boolean;
  unavailableReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SellerApplication = {
  id: string;
  userId: string;
  shopName: string;
  shop_name?: string;
  legalName?: string;
  legal_name?: string;
  idCardFrontImage?: string;
  idCardBackImage?: string;
  idCardFrontUrl?: string;
  idCardBackUrl?: string;
  id_card_front_url?: string;
  id_card_back_url?: string;
  selfieUrl?: string | null;
  selfie_url?: string | null;
  phone?: string;
  pickupAddress: string;
  bankName: string | null;
  bankAccountNumber: string;
  bankAccountName?: string;
  bankAccountHolder?: string;
  vietQr?: string | null;
  sellingDescription?: string | null;
  acceptedSellerTerms?: boolean;
  status: SellerApplicationStatus;
  subscriptionPlan?: "FREE" | "PREMIUM";
  subscriptionExpiresAt?: string | null;
  rejectionReason: string | null;
  reviewedByAdminId: string | null;
  reviewedAt: string | null;
  rejectedReason?: string | null;
  reviewedBy?: string | null;
  user?: Pick<User, "id" | "email" | "name" | "phone" | "address" | "role" | "isVerified" | "sellerStatus" | "createdAt"> & {
    isBanned?: boolean;
  };
  createdAt: string;
  updatedAt: string;
};

export type SellerShopProfile = {
  id: string;
  shopName: string;
  pickupAddress: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  status: SellerApplicationStatus;
  subscriptionPlan?: "FREE" | "PREMIUM";
  subscriptionExpiresAt?: string | null;
  user: { id: string; name: string; avatar: string | null; bio: string | null };
  canEdit: boolean;
};

export type UpdateSellerShopPayload = Partial<
  Pick<SellerShopProfile, "shopName" | "pickupAddress" | "bankName" | "bankAccountName" | "bankAccountNumber">
> & { bio?: string | null };

export type ReputationInfo = {
  score: number;
  minToSell: number;
  minToBuy: number;
  newSellerListingLimit: number;
  rules: Record<string, number>;
  events: { id: string; delta: number; reason: string; note: string | null; orderId: string | null; createdAt: string }[];
};

export type ProductHoldItem = {
  id: string;
  productId: string;
  orderId?: string | null;
  buyerMarkedPaid?: boolean;
  status: string;
  expiresAt: string;
  createdAt: string;
  product: {
    id: string;
    title: string;
    images: string[];
    price: number;
    brand: string | null;
    size: string | null;
    sellerId: string;
    shopName: string | null;
  } | null;
};

export type ChatPartner = { id: string; name: string; avatar: string | null; role?: string };

export type ConversationSummary = {
  id: string;
  role: "buyer" | "seller";
  otherUser: ChatPartner;
  product: { id: string; title: string; images: string[]; price: number; status: string; availabilityStatus: string } | null;
  lastMessage: { body: string; createdAt: string; senderId: string; senderType?: "buyer" | "seller" } | null;
  lastMessageAt: string;
  unread: number;
};

export type ChatMessage = { id: string; senderId: string; senderType?: "buyer" | "seller"; body: string; createdAt: string };

export type WalletTopupRequest = {
  id: string;
  amount: number;
  transferCode: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  note: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
};

export type ConversationWalletRequests = {
  topups: WalletTopupRequest[];
  withdrawals: (WalletWithdrawal & { qrUrl: string; bankCode: string; transferMemo: string })[];
};

export type ConversationDetail = {
  conversation: { id: string; role: "buyer" | "seller"; otherUser: ChatPartner; product: ConversationSummary["product"] };
  messages: ChatMessage[];
  walletRequests?: ConversationWalletRequests | null;
};

export type PaymentInfo = {
  configured: boolean;
  bankName: string;
  bankCode: string;
  accountNumber: string;
  accountName: string;
  memoPrefix: string;
};

export type OrderPaymentInfo = PaymentInfo & {
  payeeType: "SELLER";
  shopName: string;
  amount: number;
  transferContent: string;
  qrUrl: string;
};

export type WalletTransaction = {
  id: string;
  type:
    | "TOPUP"
    | "LISTING_FEE"
    | "LISTING_REFUND"
    | "WITHDRAWAL"
    | "WITHDRAWAL_REFUND"
    | "AUCTION_FORFEIT"
    | "AUCTION_COMPENSATION"
    | "AUCTION_HOLD"
    | "AUCTION_REFUND"
    | "AUCTION_PAYMENT"
    | "AUCTION_SALE";
  refId?: string | null;
  amount: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
};

export type WalletWithdrawal = {
  id: string;
  amount: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  status: "PENDING" | "COMPLETED" | "REJECTED";
  note: string | null;
  processedAt?: string | null;
  createdAt: string;
};

export type AdminWithdrawal = WalletWithdrawal & {
  user: { id: string; name: string; email: string; role?: string; sellerProfile?: { shopName: string } | null };
  qrUrl?: string;
  bankCode?: string;
  transferMemo?: string;
  conversationId?: string | null;
};

export type AdminTopupRequest = WalletTopupRequest & {
  conversationId?: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    role?: string;
    walletBalance?: number;
    sellerProfile?: { shopName: string } | null;
  };
};

export type WalletInfo = {
  balance: number;
  locked?: number;
  heldInAuctions?: number;
  available?: number;
  depositPercent?: number;
  feePercent: number;
  minTopup: number;
  minWithdraw: number;
  adminConversationId?: string | null;
  withdrawBank: { configured: boolean; bankName: string; accountNumber: string; accountName: string };
  withdrawals: WalletWithdrawal[];
  topupRequests?: WalletTopupRequest[];
  transactions: WalletTransaction[];
  topup: {
    configured: boolean;
    bankName: string;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    transferContent: string;
    amount: number;
    qrUrl: string;
    autoDetect: boolean;
  };
};

export type SellerSalesReport = {
  months: number;
  feeRate: number;
  totals: { orders: number; gross: number; fee: number; net: number; paidOut: number; pendingPayout: number };
  monthly: { month: string; orders: number; gross: number; fee: number; net: number }[];
  topProducts: { productId: string; title: string; orders: number; gross: number }[];
  recentSettled: {
    id: string;
    title: string;
    createdAt: string;
    totalPrice: number;
    platformFeeAmount: number;
    sellerPayoutAmount: number;
    payoutPaidAt: string | null;
  }[];
};

export type SellerStats = {
  products: { total: number; byStatus: Record<string, number> };
  orders: { total: number; byStatus: Record<string, number> };
  revenue: { total: number; thisMonth: number };
  platformFees: { rate: number; total: number };
  payout: { net: number; pending: number };
  liveAuctions: number;
};

export type CreateUserPayload = {
  email: string;
  name: string;
  password: string;
  phone?: string;
  address?: string;
  role: "BUYER" | "SELLER";
  shopName?: string;
};

export type SellerReport = {
  id: string;
  reporterId: string;
  targetType?: "USER" | "PRODUCT" | "ORDER";
  targetId?: string;
  sellerId?: string;
  reason: string;
  description?: string | null;
  status: ReportStatus;
  resolutionAction?: "WARN" | "SUSPEND" | "DISMISS" | null;
  resolutionNote?: string | null;
  reporter?: Pick<User, "id" | "email" | "name" | "avatar">;
  resolvedByAdmin?: Pick<User, "id" | "email" | "name">;
  seller?: SellerPublic;
  createdAt: string;
  updatedAt: string;
};

export type CreateReportPayload = {
  targetType: "USER" | "PRODUCT" | "ORDER";
  targetId: string;
  reason: string;
  description?: string;
};

export type AdminSubscriptionRequest = SellerSubscriptionHistoryRow & {
  sellerProfileId?: string;
  reviewedAt?: string | null;
  sellerProfile?: {
    id: string;
    userId: string;
    shopName: string;
    subscriptionPlan?: "FREE" | "PREMIUM";
    subscriptionExpiresAt?: string | null;
    user?: Pick<User, "id" | "email" | "name" | "phone" | "role"> & { isBanned?: boolean };
  };
};

export type ProductListQuery = {
  page?: number;
  limit?: number;
  category?: string;
  condition?: ProductCondition;
  status?: ProductStatus;
  availabilityStatus?: ProductAvailabilityStatus;
  minPrice?: number;
  maxPrice?: number;
  search?: string;
  sellerId?: string;
  sortBy?: "price_asc" | "price_desc" | "newest" | "popular";
};

export type AuctionListQuery = {
  page?: number;
  limit?: number;
  status?: AuctionStatus;
  category?: string;
};

export type PageQuery = {
  page?: number;
  limit?: number;
};

export type OrderListQuery = PageQuery & {
  role?: "buyer" | "seller";
  status?: OrderStatus;
};

export type UserListQuery = PageQuery & {
  search?: string;
  status?: "active" | "banned";
  sortBy?: "createdAt" | "email" | "name" | "role";
  sortOrder?: "asc" | "desc";
};

export type AdminApplicationQuery = PageQuery & {
  status?: SellerApplicationStatus | "ALL";
};

export type AdminReportQuery = PageQuery & {
  status?: ReportStatus | "ALL";
};

export type AdminProductQuery = PageQuery & {
  status?: ProductStatus | "ALL";
  sellerId?: string;
  sortBy?: "createdAt" | "price" | "title" | "status" | "viewCount" | "availabilityStatus";
  sortOrder?: "asc" | "desc";
};

export type CreateProductPayload = {
  title: string;
  description: string;
  price: number;
  category: string;
  condition: ProductCondition;
  quantity?: 1;
  images?: Array<string | File>;
  brand?: string;
  size?: string;
  color?: string;
  availabilityStatus?: "available" | "upcoming_drop";
  status?: "ACTIVE" | "INACTIVE";
  tags?: string[];
};

export type CreateAuctionPayload = {
  productId: string;
  startPrice: number;
  minIncrement?: number;
  startTime: string;
  endTime: string;
};

export type UpdateUserPayload = Partial<
  Pick<User, "name" | "bio" | "phone" | "address" | "avatar">
>;
// bio, phone, address, avatar gửi null để xoá giá trị.

export class ApiError extends Error {
  status: number;
  code?: string;
  required?: number;
  available?: number;
  shortfall?: number;
  alreadyHeld?: number;
  totalRequired?: number;
  errors?: Record<string, string[]>;
  requiresOtp?: boolean;
  requiresRegister?: boolean;
  email?: string;
  retryAfter?: number;

  constructor(
    message: string,
    status: number,
    errors?: Record<string, string[]>,
    meta?: Pick<
      ApiErrorResponse,
      | "code"
      | "required"
      | "available"
      | "shortfall"
      | "alreadyHeld"
      | "totalRequired"
      | "requiresOtp"
      | "requiresRegister"
      | "email"
      | "retryAfter"
    >
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.code = meta?.code;
    this.required = meta?.required;
    this.available = meta?.available;
    this.shortfall = meta?.shortfall;
    this.alreadyHeld = meta?.alreadyHeld;
    this.totalRequired = meta?.totalRequired;
    this.requiresOtp = meta?.requiresOtp;
    this.requiresRegister = meta?.requiresRegister;
    this.email = meta?.email;
    this.retryAfter = meta?.retryAfter;
  }
}

export function getStoredToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setStoredAuth(token: string, user: AuthUser | User) {
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_FLAG_KEY, "true");
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_FLAG_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
}

export function getStoredUser(): AuthUser | User | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser | User) : null;
  } catch {
    return null;
  }
}

export function setPendingOtpEmail(email: string) {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(PENDING_OTP_EMAIL_KEY, email);
}

export function getPendingOtpEmail() {
  if (typeof window === "undefined") return "";
  return sessionStorage.getItem(PENDING_OTP_EMAIL_KEY) ?? "";
}

export function clearPendingOtpEmail() {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(PENDING_OTP_EMAIL_KEY);
}

function toQueryString(params?: Record<string, string | number | undefined>) {
  if (!params) return "";
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const qs = query.toString();
  return qs ? `?${qs}` : "";
}

function productRequestBody(payload: Partial<CreateProductPayload>, forceFormData = false) {
  const images = payload.images ?? [];
  const fileImages =
    typeof File !== "undefined" ? images.filter((image): image is File => image instanceof File) : [];

  if (!forceFormData && fileImages.length === 0) return JSON.stringify(payload);

  const formData = new FormData();
  if (payload.title !== undefined) formData.append("title", payload.title);
  if (payload.description !== undefined) formData.append("description", payload.description);
  if (payload.price !== undefined) formData.append("price", String(payload.price));
  if (payload.category !== undefined) formData.append("category", payload.category);
  if (payload.condition !== undefined) formData.append("condition", payload.condition);
  if (payload.quantity !== undefined) formData.append("quantity", String(payload.quantity));
  if (payload.brand !== undefined) formData.append("brand", payload.brand);
  if (payload.size !== undefined) formData.append("size", payload.size);
  if (payload.color !== undefined) formData.append("color", payload.color);
  if (payload.availabilityStatus !== undefined) {
    formData.append("availabilityStatus", payload.availabilityStatus);
  }
  if (payload.status !== undefined) formData.append("status", payload.status);
  if (payload.tags !== undefined) formData.append("tags", JSON.stringify(payload.tags));

  const imageUrls: string[] = [];
  const imageOrder: string[] = [];
  let fileIndex = 0;

  images.forEach((image) => {
    if (typeof image === "string") {
      imageUrls.push(image);
      imageOrder.push(`url:${image}`);
    } else if (typeof File !== "undefined" && image instanceof File) {
      imageOrder.push(`file:${fileIndex}`);
      fileIndex += 1;
    }
  });

  if (imageUrls.length) formData.append("images", JSON.stringify(imageUrls));
  if (imageOrder.length) formData.append("imageOrder", JSON.stringify(imageOrder));
  fileImages.forEach((file) => formData.append("productImages", file));

  return formData;
}

async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers, body, ...init } = options;
  const token = auth ? getStoredToken() : null;
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    body,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });

  const json = await readJson<T | ApiErrorResponse>(response);
  const isApiError =
    typeof json === "object" &&
    json !== null &&
    "success" in json &&
    json.success === false;

  if (!response.ok || isApiError) {
    const error = json as ApiErrorResponse;
    throw new ApiError(
      error.message || `Request failed with status ${response.status}`,
      response.status,
      error.errors,
      {
        code: error.code,
        required: error.required,
        available: error.available,
        shortfall: error.shortfall,
        alreadyHeld: error.alreadyHeld,
        totalRequired: error.totalRequired,
        requiresOtp: error.requiresOtp,
        requiresRegister: error.requiresRegister,
        email: error.email,
        retryAfter: error.retryAfter,
      }
    );
  }

  return json as T;
}

export const healthApi = {
  check: () => apiRequest<{ status: "ok"; timestamp: string }>("/health"),
};

export const authApi = {
  register: (payload: { email: string; password: string; name: string }) =>
    apiRequest<RegisterOtpResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  verifyOtp: (payload: { email: string; otp: string }) =>
    apiRequest<AuthResponse>("/api/auth/verify-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resendOtp: (payload: { email: string }) =>
    apiRequest<ResendOtpResponse>("/api/auth/resend-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  me: () => apiRequest<MeResponse>("/api/auth/me", { auth: true }),
  logout: () =>
    apiRequest<{ success: true; message: string }>("/api/auth/logout", {
      method: "POST",
      auth: true,
    }),
  reputation: () => apiRequest<ApiItemResponse<ReputationInfo>>("/api/auth/reputation", { auth: true }),
  forgotPassword: (payload: { email: string }) =>
    apiRequest<{ success: true; message: string; expiresInMinutes?: number; resendCooldownSeconds?: number }>(
      "/api/auth/forgot-password",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  verifyResetOtp: (payload: { email: string; otp: string }) =>
    apiRequest<{ success: true; resetToken: string }>("/api/auth/verify-reset-otp", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  resetPassword: (payload: { token: string; password: string }) =>
    apiRequest<{ success: true; message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export const usersApi = {
  list: (query?: UserListQuery) =>
    apiRequest<ApiListResponse<User>>(`/api/users${toQueryString(query)}`, {
      auth: true,
    }),
  get: (id: string) => apiRequest<ApiItemResponse<User>>(`/api/users/${id}`),
  reviews: (id: string, limit = 10) => apiRequest<ApiItemResponse<ShopReviews>>(`/api/users/${id}/reviews?limit=${limit}`),
  update: (id: string, payload: UpdateUserPayload) =>
    apiRequest<ApiItemResponse<User>>(`/api/users/${id}`, {
      method: "PUT",
      auth: true,
      body: JSON.stringify(payload),
    }),
  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append("avatar", file);
    return apiRequest<ApiItemResponse<User> & { message: string }>("/api/users/me/avatar", {
      method: "POST",
      auth: true,
      body: formData,
    });
  },
  removeAvatar: () =>
    apiRequest<ApiItemResponse<User> & { message: string }>("/api/users/me/avatar", {
      method: "DELETE",
      auth: true,
    }),
  delete: (id: string) =>
    apiRequest<{ success: true; message: string }>(`/api/users/${id}`, {
      method: "DELETE",
      auth: true,
    }),
};

export const productsApi = {
  // auth: true để chủ shop thấy cả món đang chờ duyệt, bị từ chối hay ẩn khi lọc theo sellerId của mình.
  list: (query?: ProductListQuery) =>
    apiRequest<ApiListResponse<Product>>(`/api/products${toQueryString(query)}`, { auth: true }),
  // auth: true để server biết ai đang xem (ví dụ sản phẩm đang được chính bạn giữ).
  get: (id: string) => apiRequest<ApiItemResponse<Product>>(`/api/products/${id}`, { auth: true }),
  create: (payload: CreateProductPayload) =>
    apiRequest<ApiItemResponse<Product>>("/api/products", {
      method: "POST",
      auth: true,
      body: productRequestBody({ ...payload, quantity: 1 }, true),
    }),
  update: (id: string, payload: Partial<CreateProductPayload>) =>
    apiRequest<ApiItemResponse<Product>>(`/api/products/${id}`, {
      method: "PUT",
      auth: true,
      body: productRequestBody(payload, true),
    }),
  delete: (id: string) =>
    apiRequest<{ success: true; message: string }>(`/api/products/${id}`, {
      method: "DELETE",
      auth: true,
    }),
};

export const auctionsApi = {
  list: (query?: AuctionListQuery) =>
    apiRequest<ApiListResponse<Auction>>(`/api/auctions${toQueryString(query)}`),
  get: (id: string) => apiRequest<ApiItemResponse<Auction>>(`/api/auctions/${id}`),
  create: (payload: CreateAuctionPayload) =>
    apiRequest<ApiItemResponse<Auction>>("/api/auctions", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  cancel: (id: string) =>
    apiRequest<{ success: true; message: string; data: Auction }>(
      `/api/auctions/${id}/cancel`,
      {
        method: "PATCH",
        auth: true,
      }
    ),
  close: (id: string) =>
    apiRequest<{ success: true; message: string; data: Auction }>(
      `/api/auctions/${id}/close`,
      {
        method: "POST",
        auth: true,
      }
    ),
};

export const bidsApi = {
  create: (payload: { auctionId: string; amount: number }) =>
    apiRequest<ApiItemResponse<Bid> & { extraHeld?: number; totalHeld?: number }>("/api/bids", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  forAuction: (auctionId: string, query?: PageQuery) =>
    apiRequest<ApiListResponse<Bid>>(
      `/api/bids/auction/${auctionId}${toQueryString(query)}`
    ),
  // Số tiền người dùng đang giữ trong phiên (giữ nguyên khi bị vượt giá; ra giá tiếp chỉ nộp thêm phần chênh).
  held: (auctionId: string) =>
    apiRequest<ApiItemResponse<{ held: number }>>(`/api/bids/auction/${auctionId}/held`, { auth: true }),
  myBids: (query?: PageQuery) =>
    apiRequest<ApiListResponse<Bid>>(`/api/bids/my-bids${toQueryString(query)}`, {
      auth: true,
    }),
};

export const holdsApi = {
  create: (productId: string) =>
    apiRequest<ApiItemResponse<ProductHoldItem> & { message: string }>("/api/holds", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ productId }),
    }),
  mine: () =>
    apiRequest<{
      success: true;
      data: ProductHoldItem[];
      meta: { maxActive: number; durationMinutes: number; minReputation: number };
    }>("/api/holds/my", { auth: true }),
  release: (id: string) =>
    apiRequest<{ success: true; message: string }>(`/api/holds/${id}`, { method: "DELETE", auth: true }),
};

export const conversationsApi = {
  start: (payload: { sellerId?: string; buyerId?: string; productId?: string }) =>
    apiRequest<ApiItemResponse<{ id: string }>>("/api/conversations", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  startAdminSupport: () =>
    apiRequest<ApiItemResponse<{ id: string }>>("/api/conversations/admin-support", {
      method: "POST",
      auth: true,
    }),
  list: () => apiRequest<ApiItemResponse<ConversationSummary[]>>("/api/conversations", { auth: true }),
  unreadCount: () => apiRequest<ApiItemResponse<{ unread: number }>>("/api/conversations/unread-count", { auth: true }),
  messages: (id: string, after?: string) =>
    apiRequest<ApiItemResponse<ConversationDetail>>(
      `/api/conversations/${id}/messages${after ? `?after=${encodeURIComponent(after)}` : ""}`,
      { auth: true }
    ),
  send: (id: string, body: string) =>
    apiRequest<ApiItemResponse<ChatMessage>>(`/api/conversations/${id}/messages`, {
      method: "POST",
      auth: true,
      body: JSON.stringify({ body }),
    }),
};

export type AppNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export const notificationsApi = {
  list: () => apiRequest<{ success: true; data: AppNotification[]; unread: number }>("/api/notifications", { auth: true }),
  read: (id: string) => apiRequest<{ success: true }>(`/api/notifications/${id}/read`, { method: "PATCH", auth: true }),
  readAll: () => apiRequest<{ success: true }>("/api/notifications/read-all", { method: "POST", auth: true }),
};

export const walletApi = {
  get: (amount?: number) =>
    apiRequest<ApiItemResponse<WalletInfo>>(`/api/wallet${amount ? `?amount=${amount}` : ""}`, { auth: true }),
  balance: () =>
    apiRequest<ApiItemResponse<{ balance: number; locked?: number; heldInAuctions?: number; available?: number }>>(
      "/api/wallet/balance",
      {
        auth: true,
      }
    ),
  requestTopup: (amount: number, note?: string) =>
    apiRequest<ApiItemResponse<WalletTopupRequest> & { message: string; conversationId?: string | null }>(
      "/api/wallet/topup-requests",
      {
        method: "POST",
        auth: true,
        body: JSON.stringify({ amount, note }),
      }
    ),
  withdraw: (amount: number, bank?: { bankName: string; accountNumber: string; accountName: string }) =>
    apiRequest<ApiItemResponse<WalletWithdrawal> & { message: string; conversationId?: string | null }>(
      "/api/wallet/withdrawals",
      {
        method: "POST",
        auth: true,
        body: JSON.stringify({ amount, ...(bank ?? {}) }),
      }
    ),
};

export const ordersApi = {
  list: (query?: OrderListQuery) =>
    apiRequest<ApiListResponse<Order>>(`/api/orders${toQueryString(query)}`, {
      auth: true,
    }),
  create: (payload: {
    productId: string;
    receiverName: string;
    receiverPhone: string;
    shippingAddress: string;
    note?: string;
  }) =>
    apiRequest<ApiItemResponse<Order> & { message: string }>("/api/orders", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  paymentInfo: () => apiRequest<ApiItemResponse<PaymentInfo>>("/api/orders/payment-info", { auth: true }),
  paymentInfoFor: (id: string) => apiRequest<ApiItemResponse<OrderPaymentInfo>>(`/api/orders/${id}/payment-info`, { auth: true }),
  buyerPaid: (id: string) =>
    apiRequest<ApiItemResponse<Order> & { message: string }>(`/api/orders/${id}/buyer-paid`, { method: "POST", auth: true }),
  confirmPayment: (id: string) =>
    apiRequest<ApiItemResponse<Order> & { message: string }>(`/api/orders/${id}/confirm-payment`, { method: "POST", auth: true }),
  uploadPaymentProof: (id: string, file: File) => {
    const formData = new FormData();
    formData.append("paymentProof", file);
    return apiRequest<ApiItemResponse<Order> & { message: string }>(`/api/orders/${id}/payment-proof`, {
      method: "POST",
      auth: true,
      body: formData,
    });
  },
  get: (id: string) =>
    apiRequest<ApiItemResponse<Order>>(`/api/orders/${id}`, { auth: true }),
  updateStatus: (id: string, status: OrderStatus) =>
    apiRequest<ApiItemResponse<Order>>(`/api/orders/${id}/status`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ status }),
    }),
  review: (id: string) => apiRequest<ApiItemResponse<OrderReview | null>>(`/api/orders/${id}/review`, { auth: true }),
  createReview: (id: string, payload: { rating: number; comment?: string; tags?: ReviewTag[] }) =>
    apiRequest<ApiItemResponse<OrderReview> & { message: string }>(`/api/orders/${id}/review`, {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  updateShipping: (
    id: string,
    payload: {
      receiverName: string;
      receiverPhone: string;
      shippingAddress: string;
      note?: string;
    }
  ) =>
    apiRequest<ApiItemResponse<Order> & { message: string }>(`/api/orders/${id}/shipping`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }),
};

export const cartApi = {
  list: (query?: PageQuery) =>
    apiRequest<ApiListResponse<CartItem>>(`/api/cart${toQueryString(query)}`, {
      auth: true,
    }),
  add: (productId: string) =>
    apiRequest<ApiItemResponse<CartItem>>("/api/cart", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ productId }),
    }),
  remove: (productId: string) =>
    apiRequest<{ success: true; message: string }>(`/api/cart/${productId}`, {
      method: "DELETE",
      auth: true,
    }),
  check: (productId: string) =>
    apiRequest<{ success: true; isInCart: boolean; item: CartItem | null }>(
      `/api/cart/check/${productId}`,
      { auth: true }
    ),
};

export const wishlistApi = {
  list: (query?: PageQuery) =>
    apiRequest<ApiListResponse<WishlistItem>>(
      `/api/wishlist${toQueryString(query)}`,
      { auth: true }
    ),
  add: (productId: string) =>
    apiRequest<ApiItemResponse<WishlistItem>>("/api/wishlist", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ productId }),
    }),
  remove: (productId: string) =>
    apiRequest<{ success: true; message: string }>(`/api/wishlist/${productId}`, {
      method: "DELETE",
      auth: true,
    }),
  check: (productId: string) =>
    apiRequest<{ success: true; isInWishlist: boolean }>(
      `/api/wishlist/check/${productId}`,
      { auth: true }
    ),
};

export const reportsApi = {
  create: (payload: CreateReportPayload) =>
    apiRequest<ApiItemResponse<SellerReport> & { message: string }>("/api/reports", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  mine: (query?: PageQuery) =>
    apiRequest<ApiListResponse<SellerReport>>(`/api/reports/my${toQueryString(query)}`, {
      auth: true,
    }),
};

export const sellerApi = {
  shopProfile: () =>
    apiRequest<ApiItemResponse<SellerShopProfile>>("/api/seller/profile", { auth: true }),
  updateShopProfile: (payload: UpdateSellerShopPayload) =>
    apiRequest<ApiItemResponse<SellerShopProfile> & { message: string }>("/api/seller/profile", {
      method: "PUT",
      auth: true,
      body: JSON.stringify(payload),
    }),
  stats: () => apiRequest<ApiItemResponse<SellerStats>>("/api/seller/stats", { auth: true }),
  reports: (months = 6) =>
    apiRequest<ApiItemResponse<SellerSalesReport>>(`/api/seller/reports?months=${months}`, { auth: true }),
};

export function formatVnd(amount: number) {
  return `₫${new Intl.NumberFormat("vi-VN").format(Math.round(amount || 0))}`;
}

export function formatDateOnly(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, body, ...init } = options;
  const effectiveToken = token ?? getStoredToken();
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    body,
    headers: {
      ...(!isFormData ? { "Content-Type": "application/json" } : {}),
      ...(effectiveToken ? { Authorization: `Bearer ${effectiveToken}` } : {}),
      ...headers,
    },
  });

  const json = await readJson<T | ApiErrorResponse>(response);
  const isApiError =
    typeof json === "object" &&
    json !== null &&
    "success" in json &&
    json.success === false;

  if (!response.ok || isApiError) {
    const error = json as ApiErrorResponse;
    throw new ApiError(
      error.message || `Request failed with status ${response.status}`,
      response.status,
      error.errors
    );
  }

  return json as T;
}

export type SellerSubscriptionHistoryRow = {
  id: string;
  plan: "FREE" | "PREMIUM";
  durationMonths: number;
  amount: number | null;
  paymentReference: string | null;
  note: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectedReason: string | null;
  createdAt: string;
};

export type SellerPaymentInstruction = {
  qrUrl: string;
  amount: number;
  transferCode?: string;
  packageLabel?: string;
  transferContent: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountName: string;
};

export type SellerSubscriptionData = {
  plan: "FREE" | "PREMIUM";
  rawPlan?: "FREE" | "PREMIUM";
  effectivePlan: "FREE" | "PREMIUM";
  isEffectivePremium?: boolean;
  isExpired: boolean;
  expiresAt: string | null;
  subscriptionExpiresAt?: string | null;
  active?: boolean;
  monthlyFreeProductLimit: number;
  monthlyUsedCount: number;
  monthlyRemaining: number | null;
  monthlyAuctionLimit?: number;
  monthlyAuctionsUsed?: number;
  monthlyAuctionRemaining?: number;
  monthlyPriceVnd?: number;
  premiumMonthlyPrice?: number;
  durationPricing?: Array<{
    months: number;
    amount: number;
    label: string;
  }>;
  bankAccount?: {
    bankCode: string;
    bankName: string;
    accountNumber: string;
    accountName: string;
    branch: string;
  };
  autoActivateEnabled?: boolean;
  verificationConfigured?: boolean;
  bankVerificationConfigured?: boolean;
  verificationProvider?: string | null;
  bankVerificationProvider?: string | null;
  pendingRequest?: SellerSubscriptionHistoryRow | null;
  pendingPaymentInstruction?: SellerPaymentInstruction | null;
};

export const sellerSubscriptionApi = {
  get: () =>
    apiRequest<{ success: true; data: SellerSubscriptionData; history?: SellerSubscriptionHistoryRow[] }>(
      "/api/seller/subscription",
      { auth: true }
    ),
  createRequest: (durationMonths: number) =>
    apiRequest<{
      success: true;
      data: SellerSubscriptionHistoryRow;
      paymentInstruction: SellerPaymentInstruction;
    }>("/api/seller/subscription-requests", {
      method: "POST",
      auth: true,
      body: JSON.stringify({ durationMonths }),
    }),
  verifyPayment: (id: string) =>
    apiRequest<{
      success: true;
      message: string;
      verified?: boolean;
      alreadyActivated?: boolean;
      activated?: boolean;
      subscriptionExpiresAt?: string | null;
    }>(`/api/seller/subscription-requests/${id}/confirm-payment`, {
      method: "POST",
      auth: true,
    }),
  reportPayment: (id: string, note?: string) =>
    apiRequest<{
      success: true;
      reported?: boolean;
      alreadyActivated?: boolean;
      message: string;
      data?: SellerSubscriptionHistoryRow;
      conversationId?: string | null;
    }>(`/api/seller/subscription-requests/${id}/report-payment`, {
      method: "POST",
      auth: true,
      body: JSON.stringify({ note }),
    }),
  cancelPlan: () =>
    apiRequest<{ success: true; message: string }>("/api/seller/subscription/cancel", {
      method: "POST",
      auth: true,
    }),
};

export type AdminStatsPremiumItem = {
  id: string;
  shopName: string;
  plan: string;
  durationMonths: number;
  unitMonthlyPrice: number;
  amount: number;
  paymentReference: string | null;
  status: string;
  reviewedAt: string | null;
  createdAt: string;
};

export type AdminStatsOverview = {
  total_users: number;
  total_users_all?: number;
  total_accounts_all?: number;
  total_admins?: number;
  total_sellers_approved: number;
  total_sellers_all?: number;
  active_premium_sellers_count?: number;
  total_products: number;
  total_orders: number;
  today_orders?: number;
  paid_orders_count?: number;
  cancelled_orders_count?: number;
  cancelled_orders_gmv?: number;
  gmv_total: number;
  pending_sellers_count: number;
  open_reports_count: number;
  fee_rate_percent?: number;
  platform_fees_total: number;
  theoretical_fees_total?: number;
  fee_applied_orders_count?: number;
  zero_fee_orders_count?: number;
  seller_net_total?: number;
  paid_out_to_sellers_total?: number;
  settled_orders_count?: number;
  pending_payout_total: number;
  pending_payout_orders_count?: number;
  premium_monthly_price?: number;
  premium_revenue_total?: number;
  premium_approved_count?: number;
  premium_approved_months?: number;
  premium_pending_total?: number;
  premium_pending_count?: number;
  total_platform_revenue?: number;
  theoretical_platform_revenue?: number;
  premium_transactions?: AdminStatsPremiumItem[];
  premium_pending_transactions?: AdminStatsPremiumItem[];
};

export const adminApi = {
  sellerApplications: (query?: AdminApplicationQuery) =>
    apiRequest<ApiListResponse<SellerApplication>>(
      `/api/admin/sellers${toQueryString({
        ...query,
        status: query?.status === "ALL" ? undefined : query?.status,
      })}`,
      { auth: true }
    ),
  sellerApplication: (id: string) =>
    apiRequest<ApiItemResponse<SellerApplication>>(
      `/api/admin/sellers/${id}`,
      { auth: true }
    ),
  subscriptionRequests: (query?: PageQuery & { status?: "ALL" | "PENDING" | "APPROVED" | "REJECTED" }) =>
    apiRequest<ApiListResponse<AdminSubscriptionRequest>>(
      `/api/admin/subscription-requests${toQueryString({
        ...query,
        status: query?.status === "ALL" ? undefined : query?.status,
      })}`,
      { auth: true }
    ),
  approveSubscriptionRequest: (id: string, note?: string) =>
    apiRequest<{
      success: true;
      message: string;
      data: AdminSubscriptionRequest;
      subscriptionExpiresAt?: string | null;
      wasStacked?: boolean;
      previousExpiresAt?: string | null;
    }>(
      `/api/admin/subscription-requests/${id}/approve`,
      {
        method: "POST",
        auth: true,
        body: JSON.stringify({ note }),
      }
    ),
  rejectSubscriptionRequest: (id: string, reason?: string) =>
    apiRequest<{ success: true; message: string; data: AdminSubscriptionRequest }>(
      `/api/admin/subscription-requests/${id}/reject`,
      {
        method: "POST",
        auth: true,
        body: JSON.stringify({ reason: reason?.trim() || "Từ chối bởi Admin" }),
      }
    ),
  deleteSubscriptionRequest: (id: string) =>
    apiRequest<{ success: true; message: string }>(
      `/api/admin/subscription-requests/${id}`,
      {
        method: "DELETE",
        auth: true,
      }
    ),
  creditWallet: (payload: { email: string; amount: number; note: string }) =>
    apiRequest<{ success: true; message: string; data: { balance: number } }>("/api/admin/wallets/credit", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  topupRequests: (status?: "PENDING" | "APPROVED" | "REJECTED") =>
    apiRequest<ApiItemResponse<AdminTopupRequest[]>>(
      `/api/admin/topup-requests${status ? `?status=${status}` : ""}`,
      { auth: true }
    ),
  approveTopup: (id: string) =>
    apiRequest<ApiItemResponse<WalletTopupRequest & { balanceAfter: number }> & { message: string }>(
      `/api/admin/topup-requests/${id}/approve`,
      { method: "POST", auth: true }
    ),
  rejectTopup: (id: string, reason: string) =>
    apiRequest<ApiItemResponse<WalletTopupRequest> & { message: string }>(
      `/api/admin/topup-requests/${id}/reject`,
      { method: "POST", auth: true, body: JSON.stringify({ reason }) }
    ),
  withdrawals: () => apiRequest<ApiItemResponse<AdminWithdrawal[]>>("/api/admin/withdrawals", { auth: true }),
  completeWithdrawal: (id: string) =>
    apiRequest<{ success: true; message: string; data?: WalletWithdrawal & { conversationId?: string | null } }>(
      `/api/admin/withdrawals/${id}/complete`,
      { method: "PATCH", auth: true }
    ),
  rejectWithdrawal: (id: string, reason: string) =>
    apiRequest<{ success: true; message: string; data?: WalletWithdrawal & { conversationId?: string | null } }>(
      `/api/admin/withdrawals/${id}/reject`,
      {
        method: "PATCH",
        auth: true,
        body: JSON.stringify({ reason }),
      }
    ),
  updateUser: (id: string, payload: { name?: string; email?: string; phone?: string; address?: string; password?: string }) =>
    apiRequest<ApiItemResponse<User> & { message: string }>(`/api/admin/users/${id}`, { method: "PATCH", auth: true, body: JSON.stringify(payload) }),
  deleteUser: (id: string) =>
    apiRequest<{ success: true; message: string }>(`/api/admin/users/${id}`, { method: "DELETE", auth: true }),
  updateSeller: (id: string, payload: { shopName?: string; bankName?: string; bankAccountNumber?: string; bankAccountName?: string; pickupAddress?: string }) =>
    apiRequest<{ success: true; message: string }>(`/api/admin/sellers/${id}`, { method: "PATCH", auth: true, body: JSON.stringify(payload) }),
  deleteSeller: (id: string) =>
    apiRequest<{ success: true; message: string }>(`/api/admin/sellers/${id}`, { method: "DELETE", auth: true }),
  createUser: (payload: CreateUserPayload) =>
    apiRequest<ApiItemResponse<User> & { message: string }>("/api/admin/users", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  changeUserRole: (id: string, payload: { role: "BUYER" | "SELLER"; shopName?: string }) =>
    apiRequest<ApiItemResponse<User> & { message: string }>(`/api/admin/users/${id}/role`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }),
  reports: (query?: AdminReportQuery) =>
    apiRequest<ApiListResponse<SellerReport>>(
      `/api/admin/reports${toQueryString({
        ...query,
        status: query?.status === "ALL" ? undefined : query?.status,
      })}`,
      { auth: true }
    ),
  reviewReport: (
    id: string,
    payload: { action: "warn" | "suspend" | "dismiss"; note?: string }
  ) =>
    apiRequest<ApiItemResponse<SellerReport>>(
      `/api/admin/reports/${id}/resolve`,
      {
        method: "POST",
        auth: true,
        body: JSON.stringify(payload),
      }
    ),
  users: (query?: UserListQuery) =>
    apiRequest<ApiListResponse<User>>(`/api/admin/users${toQueryString(query)}`, {
      auth: true,
    }),
  banUser: (id: string, reason: string) =>
    apiRequest<ApiItemResponse<User>>(`/api/admin/users/${id}/ban`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ reason }),
    }),
  unbanUser: (id: string) =>
    apiRequest<ApiItemResponse<User>>(`/api/admin/users/${id}/unban`, {
      method: "PATCH",
      auth: true,
    }),
  resetUserPassword: (id: string, password?: string) =>
    apiRequest<{
      success: true;
      message: string;
      data: { userId: string; email: string; temporaryPassword: string };
    }>(`/api/admin/users/${id}/reset-password`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(password ? { password } : {}),
    }),
  products: (query?: AdminProductQuery) =>
    apiRequest<ApiListResponse<Product>>(
      `/api/admin/products${toQueryString({
        ...query,
        status: query?.status === "ALL" ? undefined : query?.status,
      })}`,
      { auth: true }
    ),
  hideProduct: (id: string, reason: string) =>
    apiRequest<ApiItemResponse<Product>>(`/api/admin/products/${id}/hide`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ reason }),
    }),
  approveProduct: (id: string) =>
    apiRequest<ApiItemResponse<Product> & { message: string }>(`/api/admin/products/${id}/approve`, {
      method: "PATCH",
      auth: true,
    }),
  rejectProduct: (id: string, reason: string) =>
    apiRequest<ApiItemResponse<Product> & { message: string }>(`/api/admin/products/${id}/reject`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify({ reason }),
    }),
  removeProduct: (id: string, reason: string) =>
    apiRequest<ApiItemResponse<Product>>(`/api/admin/products/${id}`, {
      method: "DELETE",
      auth: true,
      body: JSON.stringify({ reason }),
    }),
  orders: (query?: PageQuery & { paymentStatus?: PaymentStatus; orderStatus?: OrderStatus }) =>
    apiRequest<ApiListResponse<Order>>(`/api/admin/orders${toQueryString(query)}`, {
      auth: true,
    }),
  confirmOrderPayment: (id: string) =>
    apiRequest<ApiItemResponse<Order>>(`/api/admin/orders/${id}/confirm-payment`, {
      method: "PATCH",
      auth: true,
    }),
  refundOrder: (id: string, reason: string) =>
    apiRequest<ApiItemResponse<Order>>(`/api/admin/orders/${id}/refund`, {
      method: "POST",
      auth: true,
      body: JSON.stringify({ reason }),
    }),
  adjustReputation: (id: string, payload: { delta: number; reason: string }) =>
    apiRequest<ApiItemResponse<User>>(`/api/admin/users/${id}/reputation`, {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
  payoutOrder: (id: string) =>
    apiRequest<ApiItemResponse<Order>>(`/api/admin/orders/${id}/payout`, {
      method: "POST",
      auth: true,
    }),
  statsOverview: () =>
    apiRequest<ApiItemResponse<AdminStatsOverview>>("/api/admin/stats/overview", { auth: true }),
  statsGrowth: (range: "week" | "month" = "week") =>
    apiRequest<{
      success: true;
      range: "week" | "month";
      data: { date: string; users_new: number; orders_new: number; gmv: number }[];
    }>(`/api/admin/stats/growth${toQueryString({ range })}`, { auth: true }),
  topSellers: (limit = 5) =>
    apiRequest<{
      success: true;
      data: {
        seller: {
          id: string;
          email?: string;
          name?: string;
          reputation?: number;
          sellerProfile?: {
            shopName: string;
            status: string;
            subscriptionPlan?: string;
            subscriptionExpiresAt?: string | null;
          } | null;
        };
        total_orders: number;
        gmv_total: number;
        platform_fee_total?: number;
        seller_net_total?: number;
        paid_out_total?: number;
        pending_payout_total?: number;
      }[];
    }>(`/api/admin/stats/top-sellers${toQueryString({ limit })}`, { auth: true }),
  settings: () =>
    apiRequest<
      ApiItemResponse<{
        platformFeePercent: number;
        bank: PaymentInfo & { sepayConfigured: boolean };
        reputation: {
          config: {
            initial: number;
            max: number;
            minToSell: number;
            minToBuy: number;
            newSellerListingLimit: number;
            unpaidOrderHours: number;
            shipDeadlineDays: number;
          };
          rules: Record<string, number>;
        };
        holds: {
          durationMinutes: number;
          maxActive: number;
          minReputation: number;
        };
        integrations: {
          supabaseStorage: boolean;
          sepayWebhook: boolean;
          emailService: boolean;
        };
        recentLogs: {
          id: string;
          adminId: string;
          actionType: string;
          targetType: string;
          targetId: string;
          note: string | null;
          createdAt: string;
          admin?: { id: string; name: string; email: string };
        }[];
      }>
    >("/api/admin/settings", { auth: true }),
  feedback: (params?: { authorType?: "ALL" | "BUYER" | "SELLER"; status?: string; search?: string; page?: number; limit?: number }) =>
    apiRequest<
      ApiListResponse<PlatformFeedback> & { summary: PlatformFeedbackSummary }
    >(`/api/admin/feedback${toQueryString(params ?? {})}`, { auth: true }),
  updateFeedback: (id: string, payload: { status?: PlatformFeedbackStatus; isPinned?: boolean; adminNote?: string | null }) =>
    apiRequest<ApiItemResponse<PlatformFeedback>>(`/api/admin/feedback/${id}`, {
      method: "PATCH",
      auth: true,
      body: JSON.stringify(payload),
    }),
  deleteFeedback: (id: string) =>
    apiRequest<{ success: boolean; message: string }>(`/api/admin/feedback/${id}`, {
      method: "DELETE",
      auth: true,
    }),
};

export type PlatformFeedbackAuthorType = "BUYER" | "SELLER";
export type PlatformFeedbackStatus = "NEW" | "REVIEWED" | "FEATURED";

export interface PlatformFeedback {
  id: string;
  userId?: string | null;
  authorType: PlatformFeedbackAuthorType;
  authorName: string;
  authorLabel?: string | null;
  shopName?: string | null;
  rating: number;
  comment: string;
  status: PlatformFeedbackStatus;
  adminNote?: string | null;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    email: string;
    name: string;
    role: string;
    reputation?: number;
    avatar?: string | null;
  } | null;
}

export interface PlatformFeedbackSummary {
  total: number;
  buyerCount: number;
  sellerCount: number;
  newCount?: number;
  reviewedCount?: number;
  featuredCount?: number;
  averageRating: number;
}

export const feedbackApi = {
  publicList: () =>
    apiRequest<{ success: true; data: PlatformFeedback[]; summary: PlatformFeedbackSummary }>("/api/feedback/public"),
  mine: () =>
    apiRequest<{ success: true; data: PlatformFeedback[] }>("/api/feedback/my", { auth: true }),
  submit: (payload: { rating: number; comment: string; authorName?: string; authorLabel?: string }) =>
    apiRequest<ApiItemResponse<PlatformFeedback>>("/api/feedback", {
      method: "POST",
      auth: true,
      body: JSON.stringify(payload),
    }),
};




