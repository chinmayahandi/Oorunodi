import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { RoleRegistrationForm } from "@/components/auth/RoleRegistrationForm";
import { Badge } from "@/components/ui/badge";

export default function BusinessOwnerRegisterPage() {
  return (
    <AuthCardLayout
      maxWidth="lg"
      badge={<Badge variant="sunset">Business Owner Registration</Badge>}
      title="Create a Business Owner Account"
      subtitle="Create your partner account to prepare your business profile and verification documents."
    >
      <RoleRegistrationForm role="business_owner" />
    </AuthCardLayout>
  );
}
