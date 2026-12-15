import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export function extractFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = error.response?.data
  if (!data || typeof data !== 'object') return {}
  const errors: FieldErrors = {}
  for (const [field, detail] of Object.entries(data)) {
    if (
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      typeof (detail as { message: unknown }).message === 'string'
    ) {
      errors[field] = (detail as { message: string }).message
    }
  }
  return errors
}

/* Tradução das mensagens do PocketBase para o português do site */
const TRADUCOES: [RegExp, string][] = [
  [/failed to authenticate/i, 'E-mail ou senha incorretos. Confira e tente de novo.'],
  [/value must be unique/i, 'Este e-mail já tem conta. Use "Já tenho conta" para entrar.'],
  [/cannot be blank/i, 'Preencha todos os campos.'],
  [/must be at least (\d+)/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/valid email/i, 'Confira o e-mail digitado.'],
  [/passwordConfirm|values don't match/i, 'As senhas não conferem.'],
  [
    /requires valid record authorization|auth record/i,
    'Sua sessão expirou. Entre de novo na sua conta.',
  ],
  [/not allowed|only superusers|forbidden/i, 'Você não tem permissão para fazer isso.'],
  [/wasn't found|not found/i, 'Não encontramos o que você procurou.'],
  [/too many requests/i, 'Muitas tentativas seguidas. Espere um minuto e tente de novo.'],
  [/file|size|mime/i, 'Este arquivo não foi aceito. Confira o formato e o tamanho.'],
]
const GENERICA =
  'Não foi possível concluir agora. Tente de novo em instantes ou fale com um editor.'

function traduzir(msg: string): string {
  for (const [re, pt] of TRADUCOES) if (re.test(msg)) return pt
  return /[ãçéêíóôõú]/i.test(msg) ? msg : GENERICA
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? traduzir(error.message) : GENERICA
  }
  if (error.status === 0) return 'Sem conexão. Confira a internet e tente de novo.'
  const msgs = Object.values(extractFieldErrors(error))
  const texto = msgs.length > 0 ? msgs.join(' ') : error.message || ''
  return texto ? traduzir(texto) : GENERICA
}
