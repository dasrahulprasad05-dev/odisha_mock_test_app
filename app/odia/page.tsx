import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function OdiaPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "odia",
        subject: "Odia",
        apiBase: "/api/odia",
        totalBadgeCount: "୯୦୦",
        bookLabel: "ଓଡ଼ିଆ ଅଭ୍ୟାସ",
        bookIcon: "ଓ",
        bookTagline: "ବ୍ୟାକରଣ · ଅଭ୍ୟାସ",
        heroTitleTop: "ଓଡ଼ିଆ ଅଭ୍ୟାସ",
        heroTitleEm: "ଅଧ୍ୟାୟ ଅନୁସାରେ।",
        heroSubtitle: "ତିନୋଟି ଅଧ୍ୟାୟରେ ୯୦୦ଟି ଓଡ଼ିଆ ପ୍ରଶ୍ନ। ଉତ୍ତର ଦାଖଲ ପରେ ସଠିକ୍ ଉତ୍ତର ଓ ବ୍ୟାଖ୍ୟା ଦେଖନ୍ତୁ।",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle: "ତିନୋଟି ଅଧ୍ୟାୟର ପ୍ରତ୍ୟେକ ପ୍ରଶ୍ନରେ ଚାରୋଟି ବିକଳ୍ପ, ଉତ୍ତର ଓ ବ୍ୟାଖ୍ୟା ଯୋଡ଼ାଯାଇଛି।",
        libraryTitle: "Choose an Odia chapter",
        librarySubtitle: "Each chapter includes 300 questions. Answers autosave as you go; submit once to see explanations.",
        sidebarNoteTitle: "ଓଡ଼ିଆ ଶିଖନ୍ତୁ ଅଭ୍ୟାସ ସହିତ।",
        sidebarNoteBody: "ଓଡ଼ିଆ ପ୍ରଶ୍ନର ଉତ୍ତର ଦାଖଲ ପରେ ବ୍ୟାଖ୍ୟା ଦେଖନ୍ତୁ।",
        clueHeading: "EXPLANATION",
        chapterBadges: { 1: "ଶ", 2: "ଲି", 3: "ବି" },
        chapterDescriptions: {
          1: "ଶବ୍ଦର ଉତ୍ପତ୍ତି ଓ ପ୍ରକାର ଚିହ୍ନଟ କରନ୍ତୁ।",
          2: "ଲିଙ୍ଗ, ବଚନ ଓ ପୁରୁଷ ଉପରେ ଅଭ୍ୟାସ କରନ୍ତୁ।",
          3: "ବିଶେଷ୍ୟର ପ୍ରକାର ଓ ବ୍ୟବହାର ବୁଝନ୍ତୁ।",
        },
        isOdiaText: true,
      }}
    />
  );
}
