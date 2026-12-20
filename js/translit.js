/* English (Latin letters) names -> Marathi (Devanagari).
 * 1. teacher's own corrections (learned, saved in settings.translitDict)
 * 2. built-in list of common Maharashtrian first names, fathers'/mothers' names and surnames
 * 3. joined names: BHAU + SAHEB, BAPU + RAO …
 * 4. sound rules (first draft for any other name – the teacher can correct it once)
 */

const MR_NAMES = {
  // ---- boys / fathers ----
  AARAV: "आरव", AYUSH: "आयुष", AAYUSH: "आयुष", ABHISHEK: "अभिषेक", ADITYA: "आदित्य", AJAY: "अजय", AJIT: "अजित", AKASH: "आकाश",
  AMAN: "अमन", AMOL: "अमोल", ANIKET: "अनिकेत", ANIL: "अनिल", ANKIT: "अंकित", ANKUSH: "अंकुश", ANSH: "अंश", ARJUN: "अर्जुन",
  ARYAN: "आर्यन", ATHARVA: "अथर्व", AVINASH: "अविनाश", BALASAHEB: "बाळासाहेब", BHARAT: "भरत", CHETAN: "चेतन",
  DATTATRAY: "दत्तात्रय", DATTATRAYA: "दत्तात्रय", DEEPAK: "दीपक", DIPAK: "दीपक", DHIRAJ: "धीरज", DHRUV: "ध्रुव", DINESH: "दिनेश",
  DNYANESHWAR: "ज्ञानेश्वर", DNYANESH: "ज्ञानेश", GANESH: "गणेश", GAURAV: "गौरव", HARSH: "हर्ष", HARSHAL: "हर्षल", KARAN: "करण",
  KIRAN: "किरण", KRISHNA: "कृष्णा", KUNAL: "कुणाल", MAHESH: "महेश", MANGESH: "मंगेश", MANOJ: "मनोज", NAMDEV: "नामदेव",
  NAMDEO: "नामदेव", NARESH: "नरेश", NIKHIL: "निखिल", NILESH: "निलेश", NITIN: "नितीन", OM: "ओम", OMKAR: "ओंकार",
  PANDURANG: "पांडुरंग", PARTH: "पार्थ", PRAKASH: "प्रकाश", PRANAV: "प्रणव", PRASAD: "प्रसाद", PRATHAMESH: "प्रथमेश",
  PRAVIN: "प्रवीण", PRAVEEN: "प्रवीण", RAHUL: "राहुल", RAJ: "राज", RAJESH: "राजेश", RAJU: "राजू", RAMESH: "रमेश", RAVI: "रवी",
  ROHAN: "रोहन", ROHIT: "रोहित", SACHIN: "सचिन", SAGAR: "सागर", SAI: "साई", SAMARTH: "समर्थ", SANDEEP: "संदीप", SANDIP: "संदीप",
  SANJAY: "संजय", SANKET: "संकेत", SANTOSH: "संतोष", SARTHAK: "सार्थक", SATISH: "सतीश", SHIVAM: "शिवम", SHREYAS: "श्रेयस",
  SHUBHAM: "शुभम", SIDDHESH: "सिद्धेश", SOHAM: "सोहम", SUDHIR: "सुधीर", SUNIL: "सुनील", SURESH: "सुरेश", SWAPNIL: "स्वप्नील",
  TANMAY: "तन्मय", TEJAS: "तेजस", TUSHAR: "तुषार", UMESH: "उमेश", VAIBHAV: "वैभव", VEDANT: "वेदांत", VIJAY: "विजय",
  VIKAS: "विकास", VIKRAM: "विक्रम", VINOD: "विनोद", VISHAL: "विशाल", VITTHAL: "विठ्ठल", VIVEK: "विवेक", YASH: "यश",
  YOGESH: "योगेश", YUVRAJ: "युवराज", ADVAIT: "अद्वैत", ARNAV: "अर्णव", AYAAN: "अयान", AYAN: "अयान", DEV: "देव", KARTIK: "कार्तिक",
  MAYUR: "मयूर", NIRAJ: "नीरज", OJAS: "ओजस", PRATIK: "प्रतीक", RUSHIKESH: "ऋषिकेश", HRUSHIKESH: "हृषीकेश", SAMEER: "समीर",
  SAMIR: "समीर", SUMIT: "सुमित", SWARAJ: "स्वराज", SHIVRAJ: "शिवराज", VIRAJ: "विराज", ABHAY: "अभय", AMIT: "अमित", ASHOK: "अशोक",
  BABAN: "बबन", BALU: "बाळू", DILIP: "दिलीप", EKNATH: "एकनाथ", GOPAL: "गोपाळ", HANUMANT: "हनुमंत", JAYANT: "जयंत",
  KAILAS: "कैलास", KAILASH: "कैलास", KASHINATH: "काशिनाथ", LAXMAN: "लक्ष्मण", LAKSHMAN: "लक्ष्मण", MACHHINDRA: "मच्छिंद्र",
  MADHUKAR: "मधुकर", MAHADEV: "महादेव", MARUTI: "मारुती", NARAYAN: "नारायण", PANDIT: "पंडित", PRABHAKAR: "प्रभाकर",
  RAJARAM: "राजाराम", RAMDAS: "रामदास", SADASHIV: "सदाशिव", SHANKAR: "शंकर", SHIVAJI: "शिवाजी", SUBHASH: "सुभाष",
  TANAJI: "तानाजी", TUKARAM: "तुकाराम", UTTAM: "उत्तम", VASANT: "वसंत", VILAS: "विलास", VISHNU: "विष्णू", YASHWANT: "यशवंत",
  BHAGWAN: "भगवान", DNYANDEO: "ज्ञानदेव", DNYANDEV: "ज्ञानदेव", GORAKH: "गोरख", HARI: "हरी", KISHOR: "किशोर", MOHAN: "मोहन",
  NAVNATH: "नवनाथ", RAMCHANDRA: "रामचंद्र", SAMBHAJI: "संभाजी", SHAM: "शाम", SHYAM: "श्याम", SOMNATH: "सोमनाथ", SUDAM: "सुदाम",
  VAMAN: "वामन", ARUN: "अरुण", RAJENDRA: "राजेंद्र", SURENDRA: "सुरेंद्र", MAHENDRA: "महेंद्र", DEVENDRA: "देवेंद्र",
  NAGNATH: "नागनाथ", SANTAJI: "संताजी", RAMRAO: "रामराव", BALAJI: "बालाजी", DATTA: "दत्ता", DATTU: "दत्तू", DIGAMBAR: "दिगंबर",
  KRUSHNA: "कृष्णा", KESHAV: "केशव", MADHAV: "माधव", MOTIRAM: "मोतीराम", NANDKUMAR: "नंदकुमार", NANDU: "नंदू", PRADIP: "प्रदीप",
  PRADEEP: "प्रदीप", RAVINDRA: "रवींद्र", SUNILKUMAR: "सुनीलकुमार", VINAYAK: "विनायक", SHRIKANT: "श्रीकांत", SHRIKRISHNA: "श्रीकृष्ण",
  RAM: "राम", LAHU: "लहू", ARVIND: "अरविंद", BABASAHEB: "बाबासाहेब", JALINDAR: "जालिंदर", DHANAJI: "धनाजी", RAJKUMAR: "राजकुमार",
  ASHISH: "आशिष", ANAND: "आनंद", NAGESH: "नागेश", PARAG: "पराग", PRASHANT: "प्रशांत", PRAMOD: "प्रमोद", RUPESH: "रुपेश",
  SHAILESH: "शैलेश", SHASHIKANT: "शशिकांत", SUHAS: "सुहास", SUJIT: "सुजित", SANDESH: "संदेश", TATYASAHEB: "तात्यासाहेब",
  ABHIJIT: "अभिजित", ABHIJEET: "अभिजीत", ADARSH: "आदर्श", AMEY: "अमेय", ANURAG: "अनुराग", DARSHAN: "दर्शन", GANRAJ: "गणराज",
  GAJANAN: "गजानन", JAY: "जय", JAYESH: "जयेश", KETAN: "केतन", MANDAR: "मंदार", NACHIKET: "नचिकेत", NAKUL: "नकुल",
  PRANIT: "प्रणित", PRATHAM: "प्रथम", PUSHKAR: "पुष्कर", RAJVARDHAN: "राजवर्धन", RUDRA: "रुद्र", SARVESH: "सर्वेश", SHAURYA: "शौर्य",
  SHIV: "शिव", SHLOK: "श्लोक", SHRAVAN: "श्रावण", SIDDHARTH: "सिद्धार्थ", SWAYAM: "स्वयम", TANISH: "तनिष", VARAD: "वरद",
  VEDANSH: "वेदांश", VIHAAN: "विहान", VIHAN: "विहान", YUGANDHAR: "युगंधर", AYUSHMAN: "आयुष्मान", KRISH: "क्रिश", ISHAN: "ईशान",
  // ---- girls / mothers ----
  AARYA: "आर्या", ANANYA: "अनन्या", ANUSHKA: "अनुष्का", APURVA: "अपूर्वा", ARCHANA: "अर्चना", ASHWINI: "अश्विनी", BHAKTI: "भक्ती",
  DIKSHA: "दीक्षा", DIVYA: "दिव्या", DNYANESHWARI: "ज्ञानेश्वरी", GAURI: "गौरी", GAYATRI: "गायत्री", ISHA: "ईशा", ISHWARI: "ईश्वरी",
  JANHAVI: "जान्हवी", JANVI: "जान्हवी", KAJAL: "काजल", KAVYA: "काव्या", KIRTI: "कीर्ती", KOMAL: "कोमल", MADHURI: "माधुरी", MANASI: "मानसी",
  MRUNAL: "मृणाल", NANDINI: "नंदिनी", NEHA: "नेहा", PALLAVI: "पल्लवी", POOJA: "पूजा", PUJA: "पूजा", PRACHI: "प्राची",
  PRANALI: "प्रणाली", PRANJAL: "प्रांजल", PRIYA: "प्रिया", PRIYANKA: "प्रियांका", RADHA: "राधा", RANI: "राणी", RUTUJA: "ऋतुजा",
  SAKSHI: "साक्षी", SAMRUDDHI: "समृद्धी", SAMRUDHI: "समृद्धी", SANIKA: "सानिका", SANJANA: "संजना", SHRADDHA: "श्रद्धा",
  SHRAVANI: "श्रावणी", SHRUTI: "श्रुती", SIDDHI: "सिद्धी", SNEHA: "स्नेहा", SONALI: "सोनाली", SRUSHTI: "सृष्टी", SWARA: "स्वरा",
  SWATI: "स्वाती", TANVI: "तन्वी", TEJAL: "तेजल", TEJASWINI: "तेजस्विनी", TRUPTI: "तृप्ती", VAISHNAVI: "वैष्णवी", VEDIKA: "वेदिका",
  VRUSHALI: "वृषाली", YOGITA: "योगिता", ADITI: "अदिती", AKSHATA: "अक्षता", ANJALI: "अंजली", ANUJA: "अनुजा", ARPITA: "अर्पिता",
  ASMITA: "अस्मिता", DIPALI: "दिपाली", DEEPALI: "दीपाली", KALYANI: "कल्याणी", KHUSHI: "खुशी", MAYURI: "मयुरी", MONIKA: "मोनिका",
  NIKITA: "निकिता", PRATIKSHA: "प्रतीक्षा", PRERANA: "प्रेरणा", RUCHITA: "रुचिता", SAMIKSHA: "समीक्षा", SAYALI: "सायली",
  SHIVANI: "शिवानी", SUPRIYA: "सुप्रिया", TANUJA: "तनुजा", UNNATI: "उन्नती", VAIDEHI: "वैदेही", AVANTIKA: "अवंतिका",
  ARADHYA: "आराध्या", ANVI: "अन्वी", IRA: "ईरा", MRUNMAYI: "मृण्मयी", RAJASHRI: "राजश्री", RAJASHREE: "राजश्री", SHREYA: "श्रेया",
  ANKITA: "अंकिता", PURVA: "पूर्वा", GAURAVI: "गौरवी", ASHA: "आशा", CHHAYA: "छाया", JYOTI: "ज्योती", KAVITA: "कविता", LATA: "लता",
  MANGAL: "मंगल", MANISHA: "मनीषा", MEENA: "मीना", MINA: "मीना", NIRMALA: "निर्मला", PUSHPA: "पुष्पा", RANJANA: "रंजना",
  RUPALI: "रुपाली", SANGITA: "संगीता", SANGEETA: "संगीता", SARIKA: "सारिका", SAVITA: "सविता", SHARADA: "शारदा", SHARDA: "शारदा",
  SHEETAL: "शीतल", SHITAL: "शीतल", SHOBHA: "शोभा", SHUBHANGI: "शुभांगी", SUNITA: "सुनीता", SUREKHA: "सुरेखा", SUSHMA: "सुषमा",
  UJWALA: "उज्ज्वला", UJJWALA: "उज्ज्वला", USHA: "उषा", VAISHALI: "वैशाली", VANDANA: "वंदना", VARSHA: "वर्षा", VIDYA: "विद्या",
  ANITA: "अनिता", GEETA: "गीता", GITA: "गीता", KALPANA: "कल्पना", LAXMI: "लक्ष्मी", LAKSHMI: "लक्ष्मी", MADHAVI: "माधवी",
  MALATI: "मालती", MANDA: "मंदा", MANGALA: "मंगला", MEERA: "मीरा", MIRA: "मीरा", PADMA: "पद्मा", PARVATI: "पार्वती",
  PRATIBHA: "प्रतिभा", REKHA: "रेखा", RESHMA: "रेश्मा", SADHANA: "साधना", SARITA: "सरिता", SHALINI: "शालिनी", SUJATA: "सुजाता",
  SUMAN: "सुमन", SUNANDA: "सुनंदा", SUVARNA: "सुवर्णा", TARA: "तारा", VIMAL: "विमल", ALKA: "अलका", ANJANA: "अंजना",
  BHARATI: "भारती", DIPA: "दीपा", DEEPA: "दीपा", GANGA: "गंगा", HIRA: "हिरा", INDU: "इंदू", JAYSHREE: "जयश्री", JAYASHRI: "जयश्री",
  JAYSHRI: "जयश्री", KUSUM: "कुसुम", LEELA: "लीला", LILA: "लीला", MAYA: "माया", NANDA: "नंदा", PRAJAKTA: "प्राजक्ता",
  RADHIKA: "राधिका", RATNA: "रत्ना", ROHINI: "रोहिणी", SAROJ: "सरोज", SEEMA: "सीमा", SIMA: "सीमा", SONAL: "सोनल", SHILPA: "शिल्पा",
  SMITA: "स्मिता", VANITA: "वनिता", SUNILA: "सुनीला", MANJUSHA: "मंजुषा", MANJULA: "मंजुळा", SHOBHANA: "शोभना", JAYA: "जया",
  RUKMINI: "रुक्मिणी", SAKHUBAI: "सखुबाई", SINDHU: "सिंधू", SUSHILA: "सुशीला", TAI: "ताई", YAMUNA: "यमुना", ZOYA: "झोया",
  FATIMA: "फातिमा", AYESHA: "आयेशा", MANALI: "मनाली", ROSHNI: "रोशनी", SNEHAL: "स्नेहल", ANUSHREE: "अनुश्री", SHARVARI: "शर्वरी",
  // ---- surnames ----
  KAMBLE: "कांबळे", KAMBALE: "कांबळे", PATIL: "पाटील", JADHAV: "जाधव", SHINDE: "शिंदे", PAWAR: "पवार", DESHMUKH: "देशमुख",
  KULKARNI: "कुलकर्णी", GAIKWAD: "गायकवाड", MORE: "मोरे", BHOSALE: "भोसले", BHOSLE: "भोसले", CHAVAN: "चव्हाण", CHAUHAN: "चौहान",
  WAGHMARE: "वाघमारे", DESHPANDE: "देशपांडे", JOSHI: "जोशी", SAWANT: "सावंत", SURYAWANSHI: "सूर्यवंशी", SURYAVANSHI: "सूर्यवंशी",
  KADAM: "कदम", SALUNKHE: "साळुंखे", SALUNKE: "साळुंके", KALE: "काळे", MANE: "माने", LONDHE: "लोंढे", NIKAM: "निकम", THORAT: "थोरात",
  GAWADE: "गावडे", GAVADE: "गावडे", KHARAT: "खरात", SONAWANE: "सोनवणे", SONWANE: "सोनवणे", GHODKE: "घोडके", JAGTAP: "जगताप",
  KOLI: "कोळी", MALI: "माळी", DHANGAR: "धनगर", GAWALI: "गवळी", GAVALI: "गवळी", AHIRE: "अहिरे", BORADE: "बोराडे", BORSE: "बोरसे",
  BHAGAT: "भगत", CHOUDHARI: "चौधरी", CHAUDHARI: "चौधरी", DIGHE: "दिघे", GHULE: "घुले", GORE: "गोरे", GHUGE: "घुगे", INGLE: "इंगळे",
  INGALE: "इंगळे", JAGDALE: "जगदाळे", KAKADE: "काकडे", KHAIRNAR: "खैरनार", KHANDARE: "खंडारे", KSHIRSAGAR: "क्षीरसागर",
  LOKHANDE: "लोखंडे", MAHAJAN: "महाजन", MHASKE: "म्हस्के", MHATRE: "म्हात्रे", MISAL: "मिसाळ", MOHITE: "मोहिते", NAIK: "नाईक",
  NAIKWADE: "नाईकवाडे", NALAWADE: "नलावडे", PARDESHI: "परदेशी", PATHARE: "पठारे", PHULE: "फुले", POTDAR: "पोतदार", RANE: "राणे",
  RAUT: "राऊत", SATHE: "साठे", SHELKE: "शेळके", SHIRSAT: "शिरसाट", SURVE: "सुर्वे", SUTAR: "सुतार", TAMBE: "तांबे", TAWARE: "तावरे",
  THAKARE: "ठाकरे", THACKERAY: "ठाकरे", THAKUR: "ठाकूर", UBALE: "उबाळे", WAGH: "वाघ", WAGHMODE: "वाघमोडे", WANKHEDE: "वानखेडे",
  YADAV: "यादव", ZENDE: "झेंडे", AWATE: "आवटे", AWARI: "आवारी", BANSODE: "बनसोडे", BHALERAO: "भालेराव", BHISE: "भिसे", BHOR: "भोर",
  BIRADAR: "बिरादार", CHANDANE: "चांदणे", DALVI: "दळवी", DHUMAL: "धुमाळ", GADE: "गाडे", GOSAVI: "गोसावी", HAJARE: "हजारे",
  HOLKAR: "होळकर", JAWALE: "जावळे", KHOT: "खोत", KOKATE: "कोकाटे", LANDGE: "लांडगे", MAHADIK: "महाडिक", MANKAR: "मानकर",
  MULE: "मुळे", NIMBALKAR: "निंबाळकर", PINGALE: "पिंगळे", PISAL: "पिसाळ", RASAL: "रसाळ", RATHOD: "राठोड", SABLE: "साबळे",
  SAKPAL: "सकपाळ", SHELAR: "शेलार", SHIRKE: "शिर्के", SHEWALE: "शेवाळे", SHEVALE: "शेवाळे", SONAR: "सोनार", TELI: "तेली",
  TUPE: "तुपे", VANJARI: "वंजारी", WABLE: "वाबळे", KHANDAGALE: "खंडागळे", KHILARE: "खिलारे", LAD: "लाड", MALUSARE: "मालुसरे",
  SHEKH: "शेख", SHAIKH: "शेख", SHAIK: "शेख", KHAN: "खान", PATHAN: "पठाण", SAYYAD: "सय्यद", SAYYED: "सय्यद", INAMDAR: "इनामदार",
  MULLA: "मुल्ला", TAMBOLI: "तांबोळी", ATTAR: "अत्तार", GHADGE: "घाडगे", JAGDHANE: "जगधने", DHAWALE: "धावले", SHITOLE: "शितोळे",
  KATE: "काटे", KAMATH: "कामत", BHUJBAL: "भुजबळ", GAIKE: "गायके", DONGRE: "डोंगरे", SHELKAR: "शेलकर", GAVHANE: "गव्हाणे",
  GAWHANE: "गव्हाणे", HANDE: "हांडे", KAMBLEY: "कांबळे", DEOKAR: "देवकर", DEVKAR: "देवकर", ADHAV: "आढाव", JATHAR: "जठार",
  WAGHCHAURE: "वाघचौरे", NAGARE: "नगरे", BHAPKAR: "भापकर", KOLEKAR: "कोळेकर", DHOTRE: "धोत्रे", GURAV: "गुरव", PANDHARE: "पांढरे",
  KALBHOR: "काळभोर", TAKALKAR: "टकलकर", GUNJAL: "गुंजाळ", SHINGARE: "शिंगारे", SHIRSATH: "शिरसाठ", WAKCHAURE: "वाकचौरे",
  PRANJALI: "प्रांजली", MRUNALINI: "मृणालिनी", SWARALI: "स्वराली", SHIVANSH: "शिवांश", HARSHVARDHAN: "हर्षवर्धन", RUTVIK: "ऋत्विक",
  AARUSH: "आरुष", KRUTIKA: "कृतिका", GHORPADE: "घोरपडे", KHARADE: "खराडे", TAPKIR: "तपकीर", WADKAR: "वाडकर", THOMBARE: "थोंबरे",
  AKSHAY: "अक्षय", HARSHADA: "हर्षदा", HARSHITA: "हर्षिता", BHUSHAN: "भूषण", SUSHANT: "सुशांत", DARSHANA: "दर्शना", AMRUTA: "अमृता",
  SUSHIL: "सुशील", SHRUSHTI: "सृष्टी", RAJAN: "राजन", TODKAR: "तोडकर", NARENDRA: "नरेंद्र", CHANDRAKANT: "चंद्रकांत", SURYAKANT: "सूर्यकांत", PIYUSH: "पीयूष", RITESH: "रितेश", HRUTIK: "हृतिक", AKANKSHA: "आकांक्षा", SAMRUDDHA: "समृद्ध", MITALI: "मिताली",
  // ---- parts of joined names ----
  BHAU: "भाऊ", ANNA: "अण्णा", APPA: "अप्पा", BAPU: "बापू", NANA: "नाना", DADA: "दादा", TATYA: "तात्या", BABA: "बाबा", RAO: "राव",
  SAHEB: "साहेब", BAI: "बाई", NATH: "नाथ", KUMAR: "कुमार", DEO: "देव", SHRI: "श्री", SHREE: "श्री",
};

const MR_LETTERS = { A: "ए", B: "बी", C: "सी", D: "डी", E: "ई", F: "एफ", G: "जी", H: "एच", I: "आय", J: "जे", K: "के", L: "एल", M: "एम", N: "एन", O: "ओ", P: "पी", Q: "क्यू", R: "आर", S: "एस", T: "टी", U: "यू", V: "व्ही", W: "डब्ल्यू", X: "एक्स", Y: "वाय", Z: "झेड" };
const MR_SUFFIX = ["SAHEB", "RAO", "BAI", "NATH", "KUMAR", "DEO", "DAS"];
MR_NAMES.DAS = "दास";

const Translit = {
  dict() {
    return (typeof App !== "undefined" && App.state && App.state.settings.translitDict) || {};
  },

  /** whole name -> Marathi */
  name(s) {
    if (!s) return "";
    if (/[ऀ-ॿ]/.test(s) && !/[A-Za-z]/.test(s)) return s; // already Marathi
    return String(s).trim().split(/(\s+|[-.,()/])/).map((part) => (/^[A-Za-z']+$/.test(part) ? Translit.word(part) : part.trim() === "" ? " " : part)).join("").replace(/\s+/g, " ").trim();
  },

  word(w) {
    const W = w.toUpperCase().replace(/'/g, "");
    const own = Translit.dict();
    if (own[W]) return own[W];
    if (MR_NAMES[W]) return MR_NAMES[W];
    if (W.length === 1) return MR_LETTERS[W] || W;
    // joined names: BHAUSAHEB = BHAU + SAHEB, NIMBALKAR …
    for (const suf of MR_SUFFIX) {
      if (W.length > suf.length + 1 && W.endsWith(suf)) {
        const head = W.slice(0, -suf.length);
        const h = own[head] || MR_NAMES[head];
        if (h) return h + MR_NAMES[suf];
      }
    }
    // surnames ending in -KAR (WADKAR, TODKAR, MANGESHKAR): head + कर
    if (W.length > 4 && W.endsWith("KAR") && !/[AEIOU]$/.test(W.slice(0, -3))) return Translit.word(W.slice(0, -3)) + "कर";
    return Translit.rules(W.toLowerCase());
  },

  /** sound rules: Indian-English spelling -> Devanagari (a first draft) */
  rules(s) {
    const CONS = [
      ["ksh", "क्ष"], ["dny", "ज्ञ"], ["gny", "ज्ञ"], ["shn", "ष्ण"], ["sht", "ष्ट"], ["shth", "ष्ठ"], ["chh", "छ"], ["tth", "ठ्ठ"],
      ["kh", "ख"], ["gh", "घ"], ["ch", "च"], ["jh", "झ"], ["th", "थ"], ["dh", "ध"], ["ph", "फ"], ["bh", "भ"], ["sh", "श"],
      ["k", "क"], ["g", "ग"], ["c", "क"], ["j", "ज"], ["t", "त"], ["d", "द"], ["n", "न"], ["p", "प"], ["b", "ब"], ["m", "म"],
      ["y", "य"], ["r", "र"], ["l", "ल"], ["v", "व"], ["w", "व"], ["s", "स"], ["h", "ह"], ["z", "झ"], ["f", "फ"], ["q", "क"], ["x", "क्स"],
    ].sort((a, b) => b[0].length - a[0].length);
    const VOW = [["aa", "आ", "ा"], ["ai", "ऐ", "ै"], ["au", "औ", "ौ"], ["ee", "ई", "ी"], ["ii", "ई", "ी"], ["oo", "ऊ", "ू"], ["uu", "ऊ", "ू"],
      ["a", "अ", ""], ["i", "इ", "ि"], ["u", "उ", "ु"], ["e", "ए", "े"], ["o", "ओ", "ो"]];
    // common Marathi name endings
    s = s.replace(/([bcdfghjklmnpqrstvwxyz])ali$/, "$1aalee").replace(/([bcdfghjklmnpqrstvwxyz])ansh$/, "$1aansh").replace(/kant$/, "kaant");
    const shortEnd = /(ndra|ndr)$/.test(s); // NARENDRA नरेंद्र, not नरेंद्रा
    let out = "", i = 0, afterCons = false, lastVowel = null;
    let retro = false; // after र / ष / ऋ the "n" is written ण (करण, प्रवीण, मृणाल) until a blocking sound
    let prev = "";
    const isVowelAt = (k) => VOW.some(([v]) => s.startsWith(v, k));
    while (i < s.length) {
      // "kru", "vru", "hru", "tru", "pru", "mru", "sru" at the start -> कृ वृ हृ … (KRUSHNA, VRUSHALI, TRUPTI, MRUNAL, SRUSHTI)
      if (afterCons && s[i] === "r" && s[i + 1] === "u" && i <= 2) { out += "ृ"; i += 2; afterCons = false; lastVowel = "ru"; retro = true; continue; }
      const v = VOW.find(([k]) => s.startsWith(k, i));
      if (v) {
        out += afterCons ? v[2] : v[1];
        lastVowel = v[0]; afterCons = false; i += v[0].length;
        continue;
      }
      let c = CONS.find(([k]) => s.startsWith(k, i));
      if (!c) { i++; continue; }
      // "sh" after u or r is usually ष (आयुष, तुषार, वर्षा)
      if (c[0] === "sh" && (lastVowel === "u" || lastVowel === "uu") && (i + 2 >= s.length || !isVowelAt(i + 2))) c = ["sh", "ष"];
      if (c[0] === "n" && retro) c = ["n", "ण"];
      if (["r", "sh"].includes(c[0]) && c[1] !== "श") retro = true;
      else if (/^(ch|chh|j|jh|t|th|d|dh|l|s|sh|h|n|tth)$/.test(c[0])) retro = false;
      prev = c[0];
      const next = i + c[0].length;
      const nextIsCons = next < s.length && !isVowelAt(next);
      // n / m before another consonant -> anusvara (SANJAY संजय, ANSH अंश); not for nn / mm
      if ((c[0] === "n" || c[0] === "m") && nextIsCons && !afterCons && out && s[next] !== c[0] && !"yrvhl".includes(s[next])) {
        out += "ं"; i = next; lastVowel = null; continue;
      }
      if (afterCons) out += "्";
      out += c[1];
      afterCons = true; lastVowel = null; i = next;
    }
    // Marathi endings: a final "a" is long (SNEHA स्नेहा), final i / u are long (GAURI गौरी, VISHNU विष्णू)
    if (lastVowel === "a" && !afterCons && !shortEnd) out += "ा";
    else if (lastVowel === "i") out = out.replace(/ि$/, "ी").replace(/इ$/, "ई");
    else if (lastVowel === "u") out = out.replace(/ु$/, "ू").replace(/उ$/, "ऊ");
    return out;
  },

  /** teacher corrected a Marathi name: remember word by word (when the word count matches) */
  learn(english, marathi) {
    const ew = String(english || "").toUpperCase().split(/\s+/).filter(Boolean);
    const mw = String(marathi || "").split(/\s+/).filter(Boolean);
    if (!ew.length || ew.length !== mw.length) return [];
    const set = App.state.settings;
    set.translitDict = set.translitDict || {};
    const changed = [];
    ew.forEach((e, k) => {
      const W = e.replace(/[^A-Z]/g, "");
      if (!W || !/[ऀ-ॿ]/.test(mw[k])) return;
      if (Translit.word(W) !== mw[k]) { set.translitDict[W] = mw[k]; changed.push(W); }
    });
    return changed;
  },
};

/** Name to show for a student: Marathi when chosen in settings and available */
function stName(st) {
  if (!st) return "";
  const pref = App.state.settings.nameLang || "mr";
  return pref === "mr" && st.nameMr ? st.nameMr : st.name || st.nameMr || "";
}
function stField(st, f) {
  const pref = App.state.settings.nameLang || "mr";
  return pref === "mr" && st[f + "Mr"] ? st[f + "Mr"] : st[f] || st[f + "Mr"] || "";
}

/** Fill Marathi names for a student record (only fields not corrected by hand) */
function fillMarathi(st, force = false) {
  for (const f of ["name", "father", "mother"]) {
    if (!st[f]) continue;
    if (force || !st[f + "Mr"] || st[f + "MrAuto"]) {
      st[f + "Mr"] = Translit.name(st[f]);
      st[f + "MrAuto"] = true;
    }
  }
  return st;
}
