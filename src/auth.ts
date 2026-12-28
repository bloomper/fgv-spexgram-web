import "server-only";

import { betterAuth } from "better-auth";
import { genericOAuth, type GenericOAuthUserInfo, keycloak } from "better-auth/plugins/generic-oauth";
import { nextCookies } from "better-auth/next-js";
import { resolveGravatarImage } from "@bloomper/fgv-web-ui/server/gravatar";

const appUrl = process.env.BETTER_AUTH_URL;

const issuer = (process.env.KEYCLOAK_ISSUER ?? "").replace(/\/$/, "");
const endpoint = (name: string) => `${issuer}/protocol/openid-connect/${name}`;

export const auth = betterAuth({
  baseURL: appUrl,
  secret: process.env.AUTH_SECRET,
  onAPIError: {
    errorURL: "/api/auth/login-error",
  },
  // The access and refresh tokens stay on the server: getSessionContext() reads them with auth.api, which these do not
  // affect, and browser code has no use for them
  disabledPaths: ["/get-access-token", "/refresh-token", "/account-info"],
  plugins: [
    genericOAuth({
      config: [
        {
          ...keycloak({
            issuer,
            clientId: process.env.KEYCLOAK_CLIENT_ID ?? "",
            clientSecret: process.env.KEYCLOAK_CLIENT_SECRET ?? "",
            postLogoutRedirectURI: appUrl,
          }),
          authorizationUrl: endpoint("auth"),
          tokenUrl: endpoint("token"),
          userInfoUrl: endpoint("userinfo"),
          endSessionEndpoint: endpoint("logout"),
          mapProfileToUser: async (profile: GenericOAuthUserInfo) => ({
            image: profile.image ?? (await resolveGravatarImage(profile.email)),
          }),
        },
      ],
    }),
    nextCookies(),
  ],
});
