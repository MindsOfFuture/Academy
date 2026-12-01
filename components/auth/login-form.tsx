"use client";

import { cn, normalizeNextPath } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mensagemDeAuth } from "@/lib/auth-errors";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Mail, Lock, Eye, EyeOff } from "lucide-react";
import Image from "next/image";
import toast from "react-hot-toast";
import Link from 'next/link';

interface LoginFormProps extends React.ComponentPropsWithoutRef<"div"> {
  onToggleView: () => void;
}

export function LoginForm({ className, onToggleView, ...props }: LoginFormProps) {
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const searchParams = useSearchParams();

  const nextPath = normalizeNextPath(searchParams.get("next")) ?? "/protected";

  // Campos não controlados, lidos no envio: com estado do React, o que a pessoa digitava
  // antes de a página ficar interativa era apagado no primeiro re-render (celular lento).
  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const campos = e.currentTarget.elements;
    const email = (campos.namedItem("email") as HTMLInputElement).value;
    const password = (campos.namedItem("password") as HTMLInputElement).value;
    setIsLoading(true);
    setError(null);
    const supabase = createClient();
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      toast.success("Login realizado com sucesso!");
      // Navegação completa, não router.push: o menu do topo pré-carrega /protected e /trilhas
      // ainda deslogado, e o push reaproveitava esse redirecionamento para /auth (a pessoa
      // via "Login realizado" e continuava na tela de login).
      window.location.assign(nextPath);
    } catch (error: unknown) {
      const errorMessage = mensagemDeAuth(error, "Ocorreu um erro.");
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      className={cn("flex w-full flex-col items-center justify-center gap-8 bg-white p-8 md:w-1/2 lg:p-12", className)} {...props} >
      <Image src="/logo.svg" alt="Logo" width={170} height={100} />
      <div className="w-full max-w-sm text-center">
        <h2 className="text-2xl font-bold text-[#684A97]">Bem-vindo de volta!</h2>
        <div className="mx-auto mt-2 h-[3px] w-20 bg-[#684A97]"></div>
      </div>
      <form onSubmit={handleLogin} className="w-full max-w-sm space-y-6">
        <div className="relative flex items-center">
          <Mail className="absolute left-4 text-[#684A97]" size={20} />
          <Input id="email" type="email" placeholder="Email" required className="w-full rounded-full border-none bg-[#F3F0F9] py-6 pl-12 pr-4 placeholder:text-gray-500 focus-visible:ring-2 focus-visible:ring-[#684A97] focus-visible:ring-offset-2" />
        </div>

        <div className="relative flex items-center">
          <Lock className="absolute left-4 text-[#684A97]" size={20} />
          {/* O Edge desenha um olho próprio em campo de senha; `[&::-ms-reveal]:hidden` o esconde para não duplicar o botão abaixo. */}
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            placeholder="Senha"
            required
            className="w-full rounded-full border-none bg-[#F3F0F9] py-6 pl-12 pr-14 placeholder:text-gray-500 [&::-ms-reveal]:hidden focus-visible:ring-2 focus-visible:ring-[#684A97] focus-visible:ring-offset-2"
          />
          <button
            type="button"
            onClick={() => setShowPassword((p) => !p)}
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
            className="absolute right-1.5 flex h-11 w-11 items-center justify-center rounded-full text-[#684A97] transition-colors hover:text-[#5a3e85]"
          >
            {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </div>
        <div className="w-full flex text-sm">
          <Link
            href="/auth/forgot-password"
            className="font-medium text-gray-600 hover:text-[#684A97] hover:underline"
          >
            Esqueceu sua senha?
          </Link>
        </div>

        {error && <p className="text-center text-sm text-red-500">{error}</p>}
        <Button type="submit" className="w-full rounded-full bg-[#684A97] py-6 text-base font-semibold text-white hover:bg-[#5a3e85]" disabled={isLoading}>
          {isLoading ? "Entrando..." : "Entrar"}
        </Button>

        <div className="relative my-4">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-300"></div>
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="bg-white px-2 text-gray-500">ou</span>
          </div>
        </div>

        <GoogleAuthButton nextPath={nextPath} />
      </form>
      <p className="mt-4 text-center text-sm text-gray-600 md:hidden">
        Não tem uma conta?{" "}
        <button type="button" onClick={onToggleView} className="inline-flex min-h-11 items-center font-semibold text-[#684A97] underline hover:text-[#5a3e85]">
          Criar conta
        </button>
      </p>
    </div>
  );
}