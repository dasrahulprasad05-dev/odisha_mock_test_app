import ChapterPracticeRoom from "@/components/chapter-practice-room";

export default function OdiaPage() {
  return (
    <ChapterPracticeRoom
      config={{
        nav: "odia",
        subject: "Odia",
        apiBase: "/api/odia",
        totalBadgeCount: "୩,୦୦୦",
        bookLabel: "ଓଡ଼ିଆ ଅଭ୍ୟାସ",
        bookIcon: "ଓ",
        bookTagline: "ବ୍ୟାକରଣ · ଅଭ୍ୟାସ",
        heroTitleTop: "ଓଡ଼ିଆ ଅଭ୍ୟାସ",
        heroTitleEm: "ଅଧ୍ୟାୟ ଅନୁସାରେ।",
        heroSubtitle: "ଦଶଟି ଅଧ୍ୟାୟରେ ୩,୦୦୦ଟି ଓଡ଼ିଆ ପ୍ରଶ୍ନ। ଉତ୍ତର ଦାଖଲ ପରେ ସଠିକ୍ ଉତ୍ତର ଓ ବ୍ୟାଖ୍ୟା ଦେଖନ୍ତୁ।",
        bannerTitle: "QUESTION BANK CHECKED",
        bannerSubtitle: "ଦଶଟି ଅଧ୍ୟାୟର ପ୍ରତ୍ୟେକ ପ୍ରଶ୍ନରେ ଚାରୋଟି ବିକଳ୍ପ, ଉତ୍ତର ଓ ବ୍ୟାଖ୍ୟା ଯୋଡ଼ାଯାଇଛି।",
        libraryTitle: "Choose an Odia chapter",
        librarySubtitle: "Each chapter includes 300 questions. Answers autosave as you go; submit once to see explanations.",
        sidebarNoteTitle: "ଓଡ଼ିଆ ଶିଖନ୍ତୁ ଅଭ୍ୟାସ ସହିତ।",
        sidebarNoteBody: "ଓଡ଼ିଆ ପ୍ରଶ୍ନର ଉତ୍ତର ଦାଖଲ ପରେ ବ୍ୟାଖ୍ୟା ଦେଖନ୍ତୁ।",
        clueHeading: "EXPLANATION",
        chapterBadges: { 1: "ଶ", 2: "ଲି", 3: "ବି", 4: "ଶେ", 5: "ସ", 6: "ପ୍ର", 7: "ବିପ", 8: "ସମୋ", 9: "ଅନେ", 10: "କା" },
        chapterDescriptions: {
          1: "ଶବ୍ଦର ଉତ୍ପତ୍ତି ଓ ପ୍ରକାର ଚିହ୍ନଟ କରନ୍ତୁ।",
          2: "ଲିଙ୍ଗ, ବଚନ ଓ ପୁରୁଷ ଉପରେ ଅଭ୍ୟାସ କରନ୍ତୁ।",
          3: "ବିଶେଷ୍ୟର ପ୍ରକାର ଓ ବ୍ୟବହାର ବୁଝନ୍ତୁ।",
          4: "ବିଶେଷଣର ପ୍ରକାର, ରୂପାନ୍ତର ଓ ତାରତମ୍ୟ ଅଭ୍ୟାସ କରନ୍ତୁ।",
          5: "ସର୍ବନାମର ପ୍ରକାର ଓ ବାକ୍ୟରେ ଠିକ୍ ବ୍ୟବହାର ଅଭ୍ୟାସ କରନ୍ତୁ।",
          6: "ପ୍ରତିଶବ୍ଦ ଓ ସମାର୍ଥକ ଶବ୍ଦର ସଠିକ୍ ଅର୍ଥ ଚିହ୍ନଟ କରନ୍ତୁ।",
          7: "ବିପରୀତାର୍ଥକ ଶବ୍ଦ ଓ ଉପସର୍ଗଜନିତ ବିପରୀତ ଯୋଡ଼ି ଅଭ୍ୟାସ କରନ୍ତୁ।",
          8: "ସମୋଚ୍ଚାରିତ ଭିନ୍ନାର୍ଥକ ଶବ୍ଦର ସଠିକ୍ ଅର୍ଥ ଓ ବାକ୍ୟ ପ୍ରୟୋଗ ଅଭ୍ୟାସ କରନ୍ତୁ।",
          9: "ଅନେକାର୍ଥବୋଧକ ଶବ୍ଦର ବିଭିନ୍ନ ଅର୍ଥ ଓ ପ୍ରସଙ୍ଗ ଅନୁସାୟୀ ବ୍ୟବହାର ଶିଖନ୍ତୁ।",
          10: "କାରକ ଚିହ୍ନଟ, ବିଭକ୍ତି ନାମ ଓ ଚିହ୍ନ ଏବଂ ବାକ୍ୟରେ ବିଭକ୍ତି ରୂପର ସଠିକ୍ ପ୍ରୟୋଗ ଅଭ୍ୟାସ କରନ୍ତୁ।",
        },
        isOdiaText: true,
      }}
    />
  );
}
