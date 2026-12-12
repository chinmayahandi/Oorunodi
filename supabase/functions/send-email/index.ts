import { handleSendEmailRequest } from "./hook.ts";

Deno.serve(async (req: Request) => {
  return handleSendEmailRequest(req, (key: string) => Deno.env.get(key));
});
