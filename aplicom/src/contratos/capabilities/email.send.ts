import { z } from 'zod';

/**
 * Schema universal de `email.send`.
 * O conector demo valida apenas `message`; a capacidade publicada pode ser
 * mais estrita. Este arquivo é o contrato que os aplicativos devem seguir.
 */
export const EMAIL_SEND_CAPABILITY = 'email.send' as const;

export const emailSendParametersSchema = z.object({
  recipient: z.email().optional(),
  subject: z.string().max(200).optional(),
  message: z.string().min(1),
}).strict();

export type EmailSendParameters = z.infer<typeof emailSendParametersSchema>;
