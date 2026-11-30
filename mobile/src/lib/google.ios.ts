// No iPhone o botão do Google não aparece: a Apple exigiria também o "Iniciar sessão com a Apple".
export const googleDisponivel = false;

export interface ContaGoogle {
  nome: string;
  email: string;
}

export async function entrarComGoogle(): Promise<ContaGoogle | null> {
  return null;
}
