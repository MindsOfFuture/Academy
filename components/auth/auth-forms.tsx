"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { createClient } from "@/lib/supabase/client";
import { ehEmpreendaMais, normalizeNextPath } from "@/lib/utils";

export function AuthForms() {
    const searchParams = useSearchParams();
    // `?modo=cadastro` abre direto no cadastro (no celular só uma das telas aparece).
    const [view, setView] = useState<'login' | 'signup'>(
        searchParams.get("modo") === "cadastro" ? 'signup' : 'login',
    );
    const [jaEntrou, setJaEntrou] = useState(false);
    const nextPath = normalizeNextPath(searchParams.get("next"));
    const empreendedor = ehEmpreendaMais(nextPath);

    // Quem já está logado não fica parado no login. Acontece ao voltar pelo
    // navegador: o celular reabre uma cópia antiga desta tela (de quando a pessoa
    // ainda não tinha entrado) sem perguntar nada ao servidor. getUser confere a
    // sessão no Supabase, como as páginas protegidas fazem, e leva para a tela
    // inicial do site, sem tela de aviso. Se a sessão não vale lá, o formulário
    // continua aqui e não há vaivém entre as duas telas.
    useEffect(() => {
        let ativo = true;
        const conferir = async () => {
            try {
                const { data } = await createClient().auth.getUser();
                if (!ativo || !data.user) return;
                setJaEntrou(true);
                // Navegação completa: o mesmo motivo do login-form (pré-carga deslogada).
                window.location.replace("/");
            } catch {
                // Sem rede: fica o formulário.
            }
        };
        const aoVoltar = (evento: PageTransitionEvent) => {
            if (evento.persisted) void conferir();
        };
        void conferir();
        window.addEventListener("pageshow", aoVoltar);
        return () => {
            ativo = false;
            window.removeEventListener("pageshow", aoVoltar);
        };
    }, []);

    const toggleView = () => {
        setView(view === 'login' ? 'signup' : 'login');
    };

    if (jaEntrou) return null;

    return (
        <div className="relative mx-auto flex w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-2xl">
            <div className="hidden md:flex md:flex-row">
                <Suspense fallback={<div className="w-full bg-white p-8 md:w-1/2 lg:p-12" />}>
                    <LoginForm onToggleView={toggleView} />
                </Suspense>
                <SignUpForm onToggleView={toggleView} nextPath={nextPath} empreendedor={empreendedor} />
            </div>

            <div className="md:hidden">
                {view === 'login' ? (
                    <Suspense fallback={<div className="w-full bg-white p-8" />}>
                        <LoginForm onToggleView={toggleView} />
                    </Suspense>
                ) : (
                    <SignUpForm onToggleView={toggleView} nextPath={nextPath} empreendedor={empreendedor} />
                )}
            </div>
        </div>
    );
}
