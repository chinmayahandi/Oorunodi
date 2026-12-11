import { AuthCardLayout } from "@/components/auth/AuthCardLayout";
import { RoleRegistrationForm } from "@/components/auth/RoleRegistrationForm";
import { Badge } from "@/components/ui/badge";

export default function BusinessOwnerRegisterPage() {
  return (
    <AuthCardLayout
      maxWidth="lg"
      badge={<Badge variant="sunset">Business Owner Registration</Badge>}
      title="Create a Business Owner Account"
      titleKn="ಸ್ಥಳೀಯ ಪ್ರವಾಸಿ ಉದ್ಯಮಿ ಖಾತೆ ನೋಂದಣಿ"
      subtitle="Register your partner account first. Detailed business category verification activates in Phase 4."
    >
      <RoleRegistrationForm role="business_owner" />
    </AuthCardLayout>
  );
}
