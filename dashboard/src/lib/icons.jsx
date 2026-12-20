// The dashboard's icons: Hugeicons, Stroke Rounded, at one 1.5 line, so every
// mark on a screen shares the same weight, corners and round ends. Screens
// import these names; the drawing behind each one lives only here.
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Album02Icon,
  BadgeAlertIcon,
  Archive02Icon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  ArrowUpRight01Icon,
  BookOpen01Icon,
  Briefcase01Icon,
  Calendar03Icon,
  CallIcon,
  Cancel01Icon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  CodeIcon,
  Compass01Icon,
  ComputerIcon,
  Copy01Icon,
  CubeIcon,
  DashboardSpeed01Icon,
  DashboardSquare01Icon,
  Delete02Icon,
  Download01Icon,
  File01Icon,
  File02Icon,
  Files01Icon,
  Files02Icon,
  FlashIcon,
  Globe02Icon,
  Heading02Icon,
  Heading03Icon,
  HelpCircleIcon,
  Home09Icon,
  Image01Icon,
  Image02Icon,
  InboxIcon,
  DocumentCodeIcon,
  FloppyDiskIcon,
  SentIcon,
  JusticeScale01Icon,
  Share08Icon,
  ContactBookIcon,
  TaskEdit01Icon,
  LayoutBottomIcon,
  MailSend01Icon,
  WebhookIcon,
  RefreshIcon,
  ConnectIcon,
  InformationCircleIcon,
  InboxDownloadIcon,
  Key01Icon,
  Layers01Icon,
  LeftToRightListBulletIcon,
  LeftToRightListNumberIcon,
  Link01Icon,
  Loading03Icon,
  Location01Icon,
  Logout01Icon,
  Mail01Icon,
  Mail02Icon,
  Menu01Icon,
  Message01Icon,
  MinusSignIcon,
  MoreHorizontalIcon,
  MusicNote01Icon,
  News01Icon,
  NoteEditIcon,
  PenTool03Icon,
  Edit04Icon,
  PlusSignIcon,
  Queue02Icon,
  QuoteDownIcon,
  RedoIcon,
  Search01Icon,
  SeoIcon,
  ServerStack02Icon,
  Settings01Icon,
  Settings02Icon,
  Shield01Icon,
  SmartPhone01Icon,
  SourceCodeIcon,
  SparklesIcon,
  StarIcon,
  SystemUpdate01Icon,
  TextBoldIcon,
  TextItalicIcon,
  TextStrikethroughIcon,
  TextUnderlineIcon,
  Tick02Icon,
  UndoIcon,
  UnfoldMoreIcon,
  Upload01Icon,
  UserGroupIcon,
  UserListIcon,
  UserMultiple02Icon,
  Video01Icon,
  ViewIcon,
  ViewOffSlashIcon,
  WorkIcon,
  WorkHistoryIcon,
  WhatsappIcon,
} from '@hugeicons/core-free-icons';

const icon = (glyph) => {
  // A screen may still ask for a weight; every icon ignores it and keeps the
  // one line. Size comes from the className, else the text size (1em).
  // eslint-disable-next-line no-unused-vars
  const Icon = ({ weight, size, ...props }) => (
    <HugeiconsIcon icon={glyph} size={size ?? '1em'} strokeWidth={1.5} color="currentColor" aria-hidden="true" {...props} />
  );
  return Icon;
};

export const ArrowClockwise = icon(RedoIcon);
export const LinkSimple = icon(Link01Icon);
export const ListBullets = icon(LeftToRightListBulletIcon);
export const ListNumbers = icon(LeftToRightListNumberIcon);
export const Minus = icon(MinusSignIcon);
export const Quotes = icon(QuoteDownIcon);
export const CodeBlock = icon(SourceCodeIcon);
export const TextB = icon(TextBoldIcon);
export const TextHThree = icon(Heading03Icon);
export const TextHTwo = icon(Heading02Icon);
export const TextItalic = icon(TextItalicIcon);
export const TextStrikethrough = icon(TextStrikethroughIcon);
export const TextUnderline = icon(TextUnderlineIcon);
export const ArrowCounterClockwise = icon(UndoIcon);
export const ArrowLeft = icon(ArrowLeft02Icon);
export const ArrowUpRight = icon(ArrowUpRight01Icon);
export const Briefcase = icon(Briefcase01Icon);
export const CaretDown = icon(ArrowDown01Icon);
export const CalendarBlank = icon(Calendar03Icon);
export const CaretLeft = icon(ArrowLeft01Icon);
export const CaretRight = icon(ArrowRight01Icon);
export const CaretUp = icon(ArrowUp01Icon);
export const CaretUpDown = icon(UnfoldMoreIcon);
export const ChatText = icon(Message01Icon);
export const Check = icon(Tick02Icon);
export const Archive = icon(Archive02Icon);
export const CheckCircle = icon(CheckmarkCircle02Icon);
export const XCircle = icon(CancelCircleIcon);
export const CircleNotch = icon(Loading03Icon);
export const Clock = icon(Clock01Icon);
export const ClockCounterClockwise = icon(WorkHistoryIcon);
export const Code = icon(CodeIcon);
export const Compass = icon(Compass01Icon);
export const Copy = icon(Copy01Icon);
export const Cube = icon(CubeIcon);
export const DeviceMobile = icon(SmartPhone01Icon);
export const DotsThree = icon(MoreHorizontalIcon);
export const BookOpen = icon(BookOpen01Icon);
export const DownloadSimple = icon(Download01Icon);
export const Envelope = icon(Mail01Icon);
export const EnvelopeSimple = icon(Mail02Icon);
export const Eye = icon(ViewIcon);
export const Refresh = icon(RefreshIcon);
export const Key = icon(Key01Icon);
export const EyeSlash = icon(ViewOffSlashIcon);
export const File = icon(File01Icon);
export const FileText = icon(File02Icon);
export const Files = icon(Files01Icon);
export const Gauge = icon(DashboardSpeed01Icon);
export const Gear = icon(Settings01Icon);
export const GlobeHemisphereWest = icon(Globe02Icon);
export const Image = icon(Image01Icon);
export const ImageSquare = icon(Image02Icon);
export const Lightning = icon(FlashIcon);
export const List = icon(Menu01Icon);
export const MagnifyingGlass = icon(Search01Icon);
export const MapPin = icon(Location01Icon);
export const Monitor = icon(ComputerIcon);
export const MusicNote = icon(MusicNote01Icon);
export const PenNib = icon(PenTool03Icon);
export const PencilSimple = icon(Edit04Icon);
export const PencilSimpleLine = icon(Edit04Icon);
export const Phone = icon(CallIcon);
export const Plus = icon(PlusSignIcon);
export const Question = icon(HelpCircleIcon);
export const Shield = icon(Shield01Icon);
export const SignOut = icon(Logout01Icon);
export const Sparkle = icon(SparklesIcon);
export const SquaresFour = icon(DashboardSquare01Icon);
export const Stack = icon(Layers01Icon);
export const Star = icon(StarIcon);
export const Trash = icon(Delete02Icon);
export const Tray = icon(InboxIcon);
export const UploadSimple = icon(Upload01Icon);
export const Users = icon(UserGroupIcon);
export const VideoCamera = icon(Video01Icon);
export const WarningCircle = icon(BadgeAlertIcon);
export const X = icon(Cancel01Icon);
export const Info = icon(InformationCircleIcon);

// Settings sections.
export const Scale = icon(JusticeScale01Icon);
export const Share = icon(Share08Icon);
export const ContactBook = icon(ContactBookIcon);
export const Whatsapp = icon(WhatsappIcon);
export const FormEdit = icon(TaskEdit01Icon);
export const LayoutBottom = icon(LayoutBottomIcon);
export const MailSend = icon(MailSend01Icon);
export const Webhook = icon(WebhookIcon);

// Resting icons for action buttons.
export const FloppyDisk = icon(FloppyDiskIcon);
export const PaperPlane = icon(SentIcon);

// The rich text editor's Markdown view.
export const MarkdownLogo = icon(DocumentCodeIcon);
export const Warning = icon(BadgeAlertIcon);
export const IconDashboard = icon(DashboardSquare01Icon);
export const IconPages = icon(Files02Icon);
export const IconBlog = icon(News01Icon);
export const IconJobs = icon(WorkIcon);
export const IconEnquiries = icon(InboxDownloadIcon);
export const IconSpam = icon(BadgeAlertIcon);
export const IconWaitlist = icon(Queue02Icon);
export const IconApplications = icon(UserListIcon);
export const IconMedia = icon(Album02Icon);
export const IconSearch = icon(SeoIcon);
export const IconHome = icon(Home09Icon);
export const IconSettings = icon(Settings02Icon);
export const IconApi = icon(ConnectIcon);
export const IconUsers = icon(UserMultiple02Icon);
export const IconDeployments = icon(ServerStack02Icon);
export const IconUpdate = icon(SystemUpdate01Icon);
export const IconPublished = icon(Globe02Icon);
export const IconDrafts = icon(NoteEditIcon);
export const IconEdit = icon(Edit04Icon);
export const IconDelete = icon(Delete02Icon);

// Drawn for this dashboard, because no library mark carries its state.
// How a page stands in search, drawn as the result itself: a site dot and
// title on the first line, the description on the two beneath. A part that
// is not written yet is dotted, and a page kept out of search is struck out.
// eslint-disable-next-line no-unused-vars
export const SearchListing = ({ title = true, description = true, hidden = false, weight, ...props }) => {
  const unwritten = { strokeDasharray: '0.01 3.2', opacity: 0.7 };
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="5" cy="6.5" r="1.75" />
      <path d="M10 6.5h9.5" {...(title ? {} : unwritten)} />
      <path d="M3.5 12.5h17M3.5 17.5h10.5" {...(description ? {} : unwritten)} />
      {hidden && <path d="M4 21L20 3" />}
    </svg>
  );
};
