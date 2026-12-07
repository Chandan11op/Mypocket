import { useAuthStore } from '../stores/authStore';

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight">Profile & Settings</h1>

      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 space-y-3 text-sm">
        <div className="flex justify-between">
          <span className="text-zinc-500">Full Name</span>
          <span className="font-medium">{user?.full_name}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Username</span>
          <span className="font-medium">@{user?.username}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Email</span>
          <span className="font-medium">{user?.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Mobile</span>
          <span className="font-medium">{user?.mobile_number}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-zinc-500">Currency</span>
          <span className="font-medium">INR (₹)</span>
        </div>
      </div>
    </div>
  );
}
