import usePageTitle from "@/hooks/usePageTitle";
import Box from "@mui/material/Box";
import Markdown from "react-markdown";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/esm/styles/prism";
import rehypeRaw from "rehype-raw";
import remarkGfm from "remark-gfm";

import getStarted from "../../../docs/get-started.md?raw";
import githubAction from "../../../docs/github-action.md?raw";
import howToUse from "../../../docs/how-to-use.md?raw";
import installation from "../../../docs/installation.md?raw";
import Sidebar from "../components/common/Sidebar";
import SidebarLayout from "../components/common/SidebarLayout";
import SidebarLink from "../components/common/SidebarLink";

// Ids are fixed (not derived from the bundled file names, which Vite
// hashes or inlines in production) so /docs/<id> links keep working.
// `hidden` docs are reachable by link but left out of the sidebar.
const docs: {
    id: string;
    title: string;
    content: string;
    hidden?: boolean;
}[] = [
    { id: "get-started", title: "Get Started", content: getStarted },
    { id: "installation", title: "Installation", content: installation },
    { id: "how-to-use", title: "How to Use", content: howToUse },
    {
        id: "github-action",
        title: "GitHub Action",
        content: githubAction,
        hidden: true,
    },
];

const Docs = () => {
    const { id } = useParams();
    const location = useLocation();
    const sidebarContent = (
        <Sidebar title="Documentation">
            {docs
                .filter((doc) => !doc.hidden)
                .map((doc) => (
                    <SidebarLink
                        key={doc.id}
                        to={`/docs/${doc.id}`}
                        isActive={location.pathname === `/docs/${doc.id}`}
                    >
                        {doc.title}
                    </SidebarLink>
                ))}
        </Sidebar>
    );

    const doc = docs.find((d) => d.id === id);
    const content = doc?.content;
    usePageTitle(doc ? `${doc.title} · Docs` : "Docs");

    // /docs/ opens the first doc instead of an empty page.
    if (!id) return <Navigate to={`/docs/${docs[0].id}/`} replace />;

    return (
        <SidebarLayout
            sidebar={sidebarContent}
            hasContent={!!content}
            welcomeTitle="Page not found"
            welcomeSubtitle="That documentation page doesn't exist. Pick one from the list."
            contentSx={{
                p: 3,
                "& .prose": { maxWidth: "none" },
            }}
        >
            <Box className="prose prose-invert">
                {content && (
                    <Markdown
                        remarkPlugins={[remarkGfm]}
                        rehypePlugins={[rehypeRaw]}
                        components={{
                            pre({ children }) {
                                return <>{children}</>;
                            },
                            code({ className, children }) {
                                const match = /language-(\w+)/.exec(
                                    className || ""
                                );
                                return match ? (
                                    <SyntaxHighlighter
                                        language={match[1]}
                                        style={vscDarkPlus}
                                    >
                                        {String(children)}
                                    </SyntaxHighlighter>
                                ) : (
                                    <code className={className}>
                                        {children}
                                    </code>
                                );
                            },
                        }}
                    >
                        {content}
                    </Markdown>
                )}
            </Box>
        </SidebarLayout>
    );
};

export default Docs;
