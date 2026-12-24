/**
 * The other words people use for what is on this site: everyday names, abbreviations, and the names of diseases in
 * French, Portuguese, Kiswahili and Arabic. The search box reads them; nobody sees them on a page.
 * Country names in those languages are not typed here: they come from the Unicode names built into Node.
 */

/**
 * Disease pages (slug in src/lib/topics.ts). A measure can also be found by the words of the page it is on.
 * After a "|" come words that are only related: they lead to the page, but never to a figure, because we have none
 * for exactly that ("cholera" must not be answered with deaths from all unsafe water).
 */
export const topicWords: Record<string, string> = {
  malaria: 'paludisme paludismo malária ملاريا mosquito mosquitoes bed nets plasmodium',
  tuberculosis: 'TB tuberculose kifua kikuu السل',
  hiv: 'AIDS SIDA VIH VVU ukimwi الإيدز antiretroviral ARV ARVs ART',
  'hepatitis-b': 'HBV hépatite hepatite homa ya ini التهاب الكبد | liver jaundice',
  'neglected-tropical-diseases': 'NTD NTDs | worms bilharzia schistosomiasis river blindness onchocerciasis elephantiasis lymphatic filariasis trachoma leprosy sleeping sickness',
  'water-sanitation-and-diarrhoeal-disease': 'WASH diarrhoea diarrhea toilets latrines hygiene clean water eau água maji مياه assainissement saneamento | cholera choléra cólera kipindupindu الكوليرا handwashing',
  measles: 'rougeole sarampo surua الحصبة rubéole rubéola german measles MMR vaccine vaccines vaccination vaccinated immunisation immunization vaccin vacina chanjo',
  'diphtheria-and-tetanus': 'DTP DTP3 diphtérie difteria dondakoo tétanos tétano pepopunda lockjaw vaccine vaccines vaccination vaccinated immunisation immunization | whooping cough pertussis coqueluche',
  'yellow-fever': 'fièvre jaune febre amarela homa ya manjano الحمى الصفراء',
  'heart-disease-cancer-diabetes-lung-disease': 'NCD NCDs noncommunicable non communicable chronic diseases cancers saratani câncer cancro السرطان cardiovascular | stroke heart attack asthma COPD',
  hypertension: 'high blood pressure BP tension artérielle hipertensão shinikizo la damu ضغط الدم',
  'diabetes-and-obesity': 'blood sugar sugar disease diabète kisukari السكري overweight obésité obesidade BMI',
  'mental-health-and-alcohol': 'suicide alcool álcool pombe drinking | depression santé mentale saúde mental afya ya akili',
  'tobacco-and-air-pollution': 'smoking smokers cigarettes tabac tabaco tumbaku smoke | cooking stoves PM2.5',
  'road-injuries': 'car accidents car crashes traffic accidents accident crash accidents de la route acidentes ajali injury',
  'maternal-health': 'pregnancy pregnant childbirth birth mothers mother grossesse gravidez mortalité maternelle mortalidade materna uzazi',
  'child-survival-and-nutrition': 'child mortality infant mortality infants baby babies newborn newborns malnutrition undernutrition hunger food utapiamlo malnutrição desnutrição mortalité infantile mortalidade infantil',
  'life-expectancy': 'how long people live lifespan longevity espérance de vie esperança de vida',
  'health-systems': 'health workers workforce médecins médicos madaktari budget UHC | hospitals clinics insurance',
};

/**
 * Measures (key in src/data/generated/indicators.json). A question about deaths is answered only by a measure that has the word
 * for the disease itself, so "paludisme" stands with the deaths and with the cases: whoever does not ask for deaths gets the cases.
 */
export const measureWords: Record<string, string> = {
  leprosy_cases: 'lepra lèpre ukoma', sleeping_sickness: 'trypanosomiasis HAT', ntd_interventions: 'worms treated',
  malaria_incidence: 'malaria cases paludisme malária', malaria_deaths: 'killed by malaria mortality paludisme malária', tb_incidence: 'TB cases tuberculose', tb_deaths: 'TB mortality tuberculose', tb_treatment: 'TB treated',
  hiv_incidence: 'HIV cases incidence VIH SIDA', hiv_prevalence: 'people living with HIV live rate VIH SIDA', hiv_deaths: 'AIDS deaths mortality VIH SIDA', art_coverage: 'HIV treatment treated ARV ART antiretrovirals 95-95-95',
  hepb3: 'vaccination immunisation immunization vaccin vacina', wash_mortality: 'diarrhoea deaths mortality WASH dirty eau assainissement água saneamento', mcv1: 'measles vaccination immunisation immunization MCV1 vaccin vacina rougeole sarampo', mcv2: 'measles vaccination immunisation immunization MCV2 vaccin vacina rougeole sarampo',
  dtp3: 'vaccination childhood immunisation immunization DTP vaccin vacina', ncd_premature: 'cancer deaths heart disease deaths NCD mortality', diabetes: 'diabetics sugar', hypertension: 'high blood pressure BP',
  hypertension_diagnosed: 'high blood pressure BP', hypertension_controlled: 'high blood pressure BP treatment', suicide: 'suicides deaths suicídio', obesity: 'overweight obese obésité obesidade', tobacco: 'smoke smokes smoker smokers smoking women men tabagisme tabagismo fumeurs fumadores', alcohol: 'drinking alcool álcool',
  air_pollution_deaths: 'dirty air mortality pollution de l’air poluição do ar', road_deaths: 'car accidents crashes injuries mortality accidents de la route acidentes de viação', water_basic: 'clean water safe water access eau potable água potável', sanitation_basic: 'toilets latrines access assainissement saneamento latrinas',
  maternal_mortality: 'maternal deaths mothers women dying die dies died childbirth giving birth pregnancy maternelle materna mères mães', under5_mortality: 'child mortality child deaths children kids dying die dies died under 5 deaths infant mortality infantile infantil enfants crianças', neonatal_mortality: 'newborn mortality newborn deaths infant mortality infant deaths baby deaths babies dying die dies died néonatale neonatal nouveau-nés recém-nascidos',
  stunting: 'malnutrition undernutrition short for age retard de croissance desnutrição crónica', anaemia_women: 'anemia iron pregnancy anémie', life_expectancy: 'how long people live espérance de vie esperança de vida', uhc_index: 'UHC access to health services couverture sanitaire universelle cobertura universal de saúde', doctors: 'physicians doctor médecins médicos', nurses: 'nurse midwife health workers infirmiers infirmières enfermeiros enfermeiras',
  population: 'how many people live inhabitants habitants habitantes população', gdp_per_head: 'GDP per head per capita gross domestic product income economy poverty PIB', fertility: 'fertility rate children per woman babies fécondité fecundidade', under15: 'young children youth age', urban: 'cities towns urban population urbanisation', birth_rate: 'birth rate births',
  health_spending: 'health budget expenditure money', out_of_pocket: 'fees cost of care paying',
};

/** Countries (code in src/data/countries.json): short names, old names and the long ones that other publishers write, when they are neither in that file nor among the Unicode names. */
export const countryWords: Record<string, string[]> = {
  COD: ['DR Congo', 'Congo-Kinshasa', 'RD Congo', 'RDC', 'Zaire', 'République démocratique du Congo'], COG: ['Congo-Brazzaville', 'Congo Republic'],
  CAF: ['CAR', 'RCA', 'Centrafrique'], ZAF: ['RSA'], BFA: ['Upper Volta'],
  EGY: ['Arab Republic of Egypt', 'Egipto'], DJI: ['Djibuti'], SWZ: ['Suazilândia'], LBY: ['Libyan Arab Jamahiriya'], COM: ['Union of the Comoros'],
  SOM: ['Federal Republic of Somalia'], MUS: ['Île Maurice', 'Maurício'],
};

/** Pages in the menu (address in src/site.ts). */
export const pageWords: Record<string, string> = {
  '/watch/countries/': 'country profiles map maps provinces regions counties districts atlas demographics briefs population births income economy GDP per head per capita',
  '/watch/diseases/': 'disease illness conditions health topics',
  '/watch/explorer/': 'explore indicators chart charts graph map ranking statistics trends compare countries',
  '/watch/compare/': 'comparison correlation scatter bubble relationship compare',
  '/watch/scorecard/': 'scorecard SDG goals progress',
  '/watch/readiness/': 'IHR SPAR preparedness capacity international health regulations pandemic score',
  '/data/': 'csv excel xlsx json api dataset datasets open data spreadsheet tables files raw data licence license credit copyright',
  '/library/#open-data': 'csv excel xlsx json api dataset datasets open data spreadsheet tables files raw data licence license credit copyright',
  '/watch/': 'latest dashboard now current surveillance',
  '/watch/signals/': 'outbreak outbreaks timeline history playback map alerts epidemic epidemics disease outbreak news near me',
  '/watch/bulletin/': 'situation report sitrep newsletter pdf week',
  '/watch/climate/': 'rainfall weather flood floods forecast',
  '/models/': 'run a model simulate simulation simulator SEIR SIR epidemic model modelling modeling',
  '/models/measles-school/': 'classroom simulation outbreak herd immunity teacher teaching lesson pupils école enseignant leçon escola professor aula',
  '/watch/outlook/': 'forecast projection future prediction predictions goals SDG target',
  '/breakthroughs/': 'new methods trial evidence tested',
  '/software/': 'app apps tools EpiSphere program github repository source code open source',
  '/watch/guess/': 'quiz game play test yourself',
  '/glossary/': 'glossary definitions definition meaning terms dictionary',
  '/methods/': 'methodology methods method calculated formulas assumptions statistics how',
  '/standards/': 'trust reliable quality policy rules standards licence license credit copyright reuse',
  '/limitations/': 'limitations caveats uncertainty accuracy',
  '/sources/': 'sources where data comes from updated update fresh quality check audit review',
  '/corrections/': 'mistakes mistake errors error wrong fixed report',
  '/briefings/': 'blog articles analysis essays',
  '/climate/': 'climate change heat floods drought global warming',
  '/research/': 'papers publications programmes studies',
  '/library/': 'forms template line list situation report',
  '/videos/': 'youtube film',
  '/courses/': 'training learn lessons course iLearnZed',
  '/task-force/': 'about us team people members mission vision founder governance behind this site owner owns runs made',
  '/partners/': 'partner partners partnership donate donor fund funding sponsor NGO collaborate',
  '/advisory/': 'help advice consulting ministry consultation technical support',
  '/join/': 'volunteer volunteers job jobs careers apply seats vacancy vacancies work with us',
  '/new/': 'latest news updates recent changes',
  '/press/': 'media journalists logo seal quote interview',
  '/roadmap/': 'plans next',
  '/contact/': 'email write message phone address report a mistake feedback',
};
