export interface MemberOption {
  userId: string;
  nickname: string;
}

export interface CurrentMemberProfileVO {
  memberId: string;
  orgId: string;
  orgRole: string;
  staffName: string | null;
  joinedAt?: string | null;
}

export interface UpdateMyMemberProfileDTO {
  staffName: string | null;
}
