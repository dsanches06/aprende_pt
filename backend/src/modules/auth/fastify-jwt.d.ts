import "@fastify/jwt";


/** Declara o campo `sub` usado no payload e no utilizador autenticado. */
declare module "@fastify/jwt" {
  /** Tipos JWT personalizados usados pelas rotas autenticadas da aplicação. */
  interface FastifyJWT {
    /** Payload assinado com o identificador da conta autenticada. */
    payload: {
      sub: string;
    };
    /** Utilizador associado ao token depois da verificação JWT. */
    user: {
      sub: string;
    };
  }
}
