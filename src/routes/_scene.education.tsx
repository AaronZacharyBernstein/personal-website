import { createFileRoute } from "@tanstack/react-router";
import {
	EDUCATION_TITLE,
	EducationWindow,
} from "#/components/education/education-window";

export const Route = createFileRoute("/_scene/education")({
	head: () => ({ meta: [{ title: EDUCATION_TITLE }] }),
	component: EducationWindow,
});
