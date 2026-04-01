'use client';

import { useState } from 'react';
import { signIn } from 'next-auth/react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Anchor, Loader2, AlertCircle } from 'lucide-react';

interface LoginDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function LoginDialog({ open, onOpenChange }: LoginDialogProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    try {
      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setError(result.error);
      } else {
        onOpenChange(false);
      }
    } catch {
      setError('登录失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    const formData = new FormData(e.currentTarget);
    const name = formData.get('reg-name') as string;
    const email = formData.get('reg-email') as string;
    const password = formData.get('reg-password') as string;
    const confirmPassword = formData.get('reg-confirm-password') as string;

    if (password !== confirmPassword) {
      setError('两次输入的密码不一致');
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || '注册失败');
        return;
      }

      // Auto-login after successful registration
      const loginResult = await signIn('credentials', {
        email,
        password,
        redirect: false,
      });

      if (loginResult?.error) {
        setError('注册成功，但自动登录失败，请手动登录');
      } else {
        onOpenChange(false);
      }
    } catch {
      setError('注册失败，请稍后重试');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px] bg-[#0a1929] border-slate-700/60 text-white p-0 gap-0">
        <DialogHeader className="p-6 pb-0">
          <div className="flex items-center gap-2.5 mb-1">
            <div className="h-8 w-8 rounded-md bg-cyan-500/20 flex items-center justify-center">
              <Anchor className="h-4 w-4 text-cyan-400" />
            </div>
            <DialogTitle className="text-lg font-bold text-white">
              Maritime GIS
            </DialogTitle>
          </div>
          <p className="text-xs text-slate-400 ml-[42px] -mt-1">
            海事地图系统
          </p>
        </DialogHeader>

        <Tabs defaultValue="login" className="px-6 pb-6 pt-4">
          <TabsList className="grid w-full grid-cols-2 bg-slate-800/50 mb-4">
            <TabsTrigger
              value="login"
              className="data-[state=active]:bg-cyan-600/30 data-[state=active]:text-cyan-300 text-slate-400 text-xs"
            >
              登录
            </TabsTrigger>
            <TabsTrigger
              value="register"
              className="data-[state=active]:bg-cyan-600/30 data-[state=active]:text-cyan-300 text-slate-400 text-xs"
            >
              注册
            </TabsTrigger>
          </TabsList>

          <TabsContent value="login">
            <form onSubmit={handleLogin} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs text-slate-300">
                  邮箱
                </Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="your@email.com"
                  required
                  className="h-9 bg-slate-800/50 border-slate-600/50 text-white text-sm placeholder:text-slate-500 focus-visible:ring-cyan-500/30 focus-visible:border-cyan-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs text-slate-300">
                  密码
                </Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  placeholder="请输入密码"
                  required
                  className="h-9 bg-slate-800/50 border-slate-600/50 text-white text-sm placeholder:text-slate-500 focus-visible:ring-cyan-500/30 focus-visible:border-cyan-500/40"
                />
              </div>

              {error && (
                <div className="flex items-center gap-1.5 text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-md px-3 py-2">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full h-9 bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                登录
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="register">
            <form onSubmit={handleRegister} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="reg-name" className="text-xs text-slate-300">
                  用户名
                </Label>
                <Input
                  id="reg-name"
                  name="reg-name"
                  type="text"
                  placeholder="请输入用户名"
                  required
                  className="h-9 bg-slate-800/50 border-slate-600/50 text-white text-sm placeholder:text-slate-500 focus-visible:ring-cyan-500/30 focus-visible:border-cyan-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reg-email" className="text-xs text-slate-300">
                  邮箱
                </Label>
                <Input
                  id="reg-email"
                  name="reg-email"
                  type="email"
                  placeholder="your@email.com"
                  required
                  className="h-9 bg-slate-800/50 border-slate-600/50 text-white text-sm placeholder:text-slate-500 focus-visible:ring-cyan-500/30 focus-visible:border-cyan-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="reg-password"
                  className="text-xs text-slate-300"
                >
                  密码
                </Label>
                <Input
                  id="reg-password"
                  name="reg-password"
                  type="password"
                  placeholder="至少6位"
                  required
                  minLength={6}
                  className="h-9 bg-slate-800/50 border-slate-600/50 text-white text-sm placeholder:text-slate-500 focus-visible:ring-cyan-500/30 focus-visible:border-cyan-500/40"
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="reg-confirm-password"
                  className="text-xs text-slate-300"
                >
                  确认密码
                </Label>
                <Input
                  id="reg-confirm-password"
                  name="reg-confirm-password"
                  type="password"
                  placeholder="再次输入密码"
                  required
                  minLength={6}
                  className="h-9 bg-slate-800/50 border-slate-600/50 text-white text-sm placeholder:text-slate-500 focus-visible:ring-cyan-500/30 focus-visible:border-cyan-500/40"
                />
              </div>

              {error && (
                <div className="flex items-center gap-1.5 text-red-400 text-xs bg-red-500/10 border border-red-500/20 rounded-md px-3 py-2">
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  {error}
                </div>
              )}

              <Button
                type="submit"
                disabled={isLoading}
                className="w-full h-9 bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-medium"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : null}
                注册
              </Button>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
