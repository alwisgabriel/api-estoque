import type { FastifyInstance } from "fastify";
import { loginSchema } from "./user.js";
import type { AuthService } from "./auth-service.js";

type AuthRoutesOptions = { service: AuthService };
const TOKEN_LIFETIME_SECONDS = 900;

export async function authRoutes(app: FastifyInstance, options: AuthRoutesOptions) {
  app.post("/auth/login", {
    config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
  }, async (request, reply) => {
    const input = loginSchema.safeParse(request.body);
    if (!input.success) {
      return reply.code(400).send({
        error: "INVALID_CREDENTIALS_FORMAT",
        message: "Informe um e-mail válido e uma senha entre 12 e 128 caracteres.",
      });
    }

    const user = await options.service.login(input.data);
    if (!user) {
      return reply.code(401).send({
        error: "INVALID_CREDENTIALS",
        message: "E-mail ou senha incorretos.",
      });
    }

    const accessToken = request.server.jwt.sign(
      { sub: user.id, email: user.email },
      { expiresIn: TOKEN_LIFETIME_SECONDS },
    );

    return reply.send({
      accessToken,
      tokenType: "Bearer",
      expiresIn: TOKEN_LIFETIME_SECONDS,
      user,
    });
  });
}
