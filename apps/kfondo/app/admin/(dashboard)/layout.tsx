import { getAdminSession } from "@/lib/admin-session";
import { AdminSessionRefresh } from "@/components/admin-session-refresh";
import { redirect } from "next/navigation";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { needsRefresh, supabase, user } = await getAdminSession();
  if (needsRefresh) return <AdminSessionRefresh />;

  if (!user) {
    redirect("/admin/login");
  }

  // 화이트리스트 체크
  const { data: adminRecord } = await supabase
    .from("admin_whitelist")
    .select("id")
    .eq("email", user.email!)
    .single();

  if (!adminRecord) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white gap-4">
        <h1 className="text-2xl font-bold text-red-500">
          접근 거부 (Access Denied)
        </h1>
        <p className="text-slate-400">
          귀하의 이메일({user.email})은 관리자 목록에 없습니다.
        </p>
        <form action="/admin/auth/signout" method="post">
          <button className="underline hover:text-white transition-colors">
            로그아웃
          </button>
        </form>
      </div>
    );
  }

  return (
    <SidebarProvider className="flex min-h-0 flex-1">
      <AppSidebar />
      <SidebarInset className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-auto p-4 lg:p-6 w-full max-w-[1600px] mx-auto">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
