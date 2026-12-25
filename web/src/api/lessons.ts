import { createRoute, z } from "@hono/zod-openapi";
import { Refused } from "../features/refused";
import { getLessons } from "../features/teaching/lessons";
import { ApiError, createApi, json, signedIn, signedOut } from "./shared";

const Lessons = z
  .object({
    lessons: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          notes: z.string().optional(),
          gestures: z
            .array(z.string())
            .openapi({ description: "Slugs, in order" }),
          updatedAt: z.string().openapi({ format: "date-time" }),
        }),
      )
      .openapi({ description: "Newest change first" }),
  })
  .openapi("Lessons");

const api = createApi();

api.openapi(
  createRoute({
    ...signedIn,
    method: "get",
    path: "/lessons",
    operationId: "getLessons",
    description: "Only for teachers and admins. Look at `role`.",
    responses: {
      200: json("The lessons of every teacher", Lessons),
      401: signedOut,
      403: json("not_allowed: not a teacher", ApiError),
    },
  }),
  async (c) => {
    if (c.var.user.role === "user") throw new Refused("not_allowed");
    const lessons = await getLessons(c.env.DB);
    return c.json(
      {
        lessons: lessons.map(({ id, name, notes, gestures, updatedAt }) => ({
          id,
          name,
          ...(notes && { notes }),
          gestures,
          updatedAt: new Date(updatedAt).toISOString(),
        })),
      },
      200,
    );
  },
);

export default api;
