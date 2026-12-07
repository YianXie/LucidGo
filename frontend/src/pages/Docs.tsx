import Box from "@mui/material/Box";
import Markdown from "react-markdown";
import { useLocation, useParams } from "react-router-dom";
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
const docs: { id: string; title: string; content: string }[] = [
    { id: "get-started", title: "Get Started", content: getStarted },
    { id: "installation", title: "Installation", content: installation },
    { id: "how-to-use", title: "How to Use", content: howToUse },
    { id: "github-action", title: "GitHub Action", content: githubAction },
];

const Docs = () => {
    const { id } = useParams();
    const location = useLocation();
    const sidebarContent = (
        <Sidebar title="Documentation">
            {docs.map((doc) => (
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

    const content = docs.find((doc) => doc.id === id)?.content;

    return (
        <SidebarLayout
            sidebar={sidebarContent}
            hasContent={!!content}
            welcomeTitle="Welcome to the documentation page"
            welcomeSubtitle="Click on a documentation to read it."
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
