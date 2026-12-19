import "@fastify/jwt";


/** Declara o campo `sub` usado no payload e no utilizador autenticado. */
declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: {
      sub: string;
    };
    user: {
      sub: string;
    };
  }
}
