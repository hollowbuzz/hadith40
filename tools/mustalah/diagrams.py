"""Diagrams shown after a unit of either text (content.py names them). Rendered by js/mustalah.js.

Kinds:
  tree   root node; a node is {'t': term key} or {'label': {en, ar}}, with optional 'sub' {en, ar} and 'kids'
  table  'cols' headings and 'rows' of cells (a cell: term key string 't:key', or {en, ar})
  chain  'nodes' of a chain of narrators; each row drops some ('drop') or hides a link ('hidden': index of the node after it)
  steps  questions in order: each 'q' with the outcome 'yes' (a term key) — otherwise go on to the next
  scale  'items' from strongest to weakest, between a 'top' and a 'bottom' label
"""


def L(en, ar):
    return {'en': en, 'ar': ar}


DIAGRAMS = {
    'routes': {
        'kind': 'tree', 'title': L('Reports by number of routes', 'الخبر باعتبار عدد طرقه'),
        'root': {'t': 'khabar', 'kids': [
            {'t': 'mutawatir', 'sub': L('no fixed number · certain knowledge', 'بلا عدد معيَّن · يفيد العلم'), 'kids': []},
            {'t': 'ahad', 'sub': L('examine the narrators', 'يُبحث عن رواته'), 'kids': [
                {'t': 'mashhur', 'sub': L('more than two', 'فوق الاثنين')},
                {'t': 'aziz', 'sub': L('two', 'اثنان')},
                {'t': 'gharib', 'sub': L('one', 'واحد'), 'kids': [
                    {'t': 'fard_mutlaq', 'sub': L('at the root of the chain', 'في أصل السند')},
                    {'t': 'fard_nisbi', 'sub': L('later in the chain', 'في أثنائه')},
                ]},
            ]},
        ]},
    },
    'maqbul': {
        'kind': 'table', 'title': L('Conditions of an accepted hadith', 'شروط الحديث المقبول'),
        'cols': [L('', ''), L('Upright narrators', 'عدالة الرواة'), L('Precision', 'الضبط'), L('Connected chain', 'اتصال السند'),
                 L('No anomaly', 'عدم الشذوذ'), L('No hidden defect', 'عدم العلة')],
        'rows': [
            ['t:sahih_lidhatih', 'y', L('complete', 'تامّ'), 'y', 'y', 'y'],
            ['t:hasan_lidhatih', 'y', L('lighter', 'خفيف'), 'y', 'y', 'y'],
            ['t:daif', L('one or more conditions missing', 'فقد شرطًا أو أكثر'), None, None, None, None],
        ],
        'foot': L('Many routes raise ḥasan li-dhātih to ṣaḥīḥ li-ghayrih, and a mildly weak report to ḥasan li-ghayrih.',
                  'تعدد الطرق يرفع الحسن لذاته إلى الصحيح لغيره، والضعيف ضعفًا يسيرًا إلى الحسن لغيره.'),
    },
    'opposition': {
        'kind': 'table', 'title': L('When narrators contradict each other', 'إذا خالف الراوي غيره'),
        'cols': [L('The one who contradicts is…', 'المخالِف'), L('Stronger version', 'الراجح'), L('Weaker version', 'المرجوح')],
        'rows': [
            [L('reliable (but outweighed)', 'ثقةٌ مقبول'), 't:mahfuz', 't:shadh'],
            [L('weak', 'ضعيف'), 't:maruf', 't:munkar'],
        ],
    },
    'mutabi': {
        'kind': 'table', 'title': L('Searching for support (iʿtibār)', 'الاعتبار'),
        'cols': [L('Another route…', 'روايةٌ أخرى…'), L('Same Companion?', 'الصحابي نفسه؟'), L('Name', 'اسمها')],
        'rows': [
            [L('joins the narrator himself', 'تلتقي بالراوي نفسه'), 'y', {'t': 'mutabi', 'sub': L('complete (tāmmah)', 'تامّة')}],
            [L('joins his teacher or higher', 'تلتقي بشيخه فمن فوقه'), 'y', {'t': 'mutabi', 'sub': L('partial (qāṣirah)', 'قاصرة')}],
            [L('a similar text', 'متنٌ يشبهه'), 'n', 't:shahid'],
        ],
    },
    'conflict': {
        'kind': 'steps', 'title': L('Two accepted hadiths that conflict', 'تعارض حديثين مقبولين'),
        'start': 't:maqbul',
        'items': [
            {'q': L('No other hadith opposes it?', 'سلم من المعارضة؟'), 'yes': 't:muhkam'},
            {'q': L('Can they be reconciled?', 'أمكن الجمع؟'), 'yes': 't:mukhtalif'},
            {'q': L('Is the later one known?', 'عُرف المتأخر؟'), 'yes': 't:nasikh', 'also': 't:mansukh'},
            {'q': L('Is one stronger?', 'أمكن الترجيح؟'), 'yes': 't:tarjih'},
            {'q': L('Otherwise', 'وإلا'), 'yes': 't:tawaqquf'},
        ],
    },
    'saqt': {
        'kind': 'chain', 'title': L('Where a narrator drops out of the chain', 'موضع السقط من الإسناد'),
        'nodes': [L('Compiler', 'المصنف'), L('Teacher', 'شيخه'), L('Narrator', 'راوٍ'), L('Successor', 'التابعي'),
                  L('Companion', 'الصحابي'), L('Prophet ﷺ', 'النبي ﷺ')],
        'rows': [
            {'t': 'muallaq', 'drop': [1, 2], 'sub': L('at the compiler’s end, one or more', 'من مبدأ السند، واحد فأكثر')},
            {'t': 'mursal', 'drop': [4], 'sub': L('after the Successor', 'بعد التابعي')},
            {'t': 'mudal', 'drop': [2, 3], 'sub': L('two or more in succession', 'اثنان فأكثر على التوالي')},
            {'t': 'munqati', 'drop': [2], 'sub': L('elsewhere, not in succession', 'في غير ذلك، لا على التوالي')},
            {'t': 'mudallas', 'hidden': 3, 'sub': L('they met, but he did not hear this from him; says “ʿan”', 'لقيه ولم يسمعه منه، وروى بـ«عن»')},
            {'t': 'mursal_khafi', 'hidden': 3, 'sub': L('contemporaries who never met', 'عاصره ولم يلقه')},
        ],
    },
    'taan': {
        'kind': 'table', 'title': L('The ten causes of criticism, most severe first', 'أسباب الطعن العشرة، من الأشد'),
        'cols': [L('Cause', 'السبب'), L('Concerns', 'يتعلق بـ'), L('Resulting report', 'النوع')],
        'rows': [
            [L('1 · lying about the Prophet ﷺ', '١ · الكذب'), L('uprightness', 'العدالة'), 't:mawdu'],
            [L('2 · being accused of lying', '٢ · التهمة بالكذب'), L('uprightness', 'العدالة'), 't:matruk'],
            [L('3 · gross errors', '٣ · فحش الغلط'), L('precision', 'الضبط'), 't:munkar'],
            [L('4 · heedlessness', '٤ · الغفلة'), L('precision', 'الضبط'), 't:munkar'],
            [L('5 · sinfulness', '٥ · الفسق'), L('uprightness', 'العدالة'), 't:munkar'],
            [L('6 · mistakes (wahm)', '٦ · الوهم'), L('precision', 'الضبط'), 't:muallal'],
            [L('7 · contradicting others', '٧ · المخالفة'), L('precision', 'الضبط'), L('mudraj · maqlūb · mazīd · muḍṭarib · muṣaḥḥaf', 'المدرج · المقلوب · المزيد · المضطرب · المصحف')],
            [L('8 · being unknown', '٨ · الجهالة'), L('uprightness', 'العدالة'), L('mubham · majhūl', 'المبهم · المجهول')],
            [L('9 · innovation', '٩ · البدعة'), L('uprightness', 'العدالة'), L('depends on the innovation', 'بحسب البدعة')],
            [L('10 · poor memory', '١٠ · سوء الحفظ'), L('precision', 'الضبط'), L('shādhdh (one view) · mukhtaliṭ', 'الشاذ على رأي · المختلط')],
        ],
    },
    'mukhalafah': {
        'kind': 'table', 'title': L('Kinds of contradiction', 'أنواع المخالفة'),
        'cols': [L('The narrator…', 'المخالفة بـ'), L('Name', 'اسمها')],
        'rows': [
            [L('changes how the chain is put together', 'تغيير سياق الإسناد'), {'t': 'mudraj', 'sub': L('in the chain', 'مدرج الإسناد')}],
            [L('merges a Companion’s words into the Prophet’s ﷺ', 'دمج موقوفٍ بمرفوع'), {'t': 'mudraj', 'sub': L('in the text', 'مدرج المتن')}],
            [L('puts something earlier or later', 'التقديم والتأخير'), 't:maqlub'],
            [L('adds a narrator', 'زيادة راوٍ'), 't:mazid'],
            [L('replaces a narrator, with nothing to prefer either version', 'إبداله ولا مرجِّح'), 't:mudtarib'],
            [L('changes letters, the wording otherwise kept', 'تغيير حروفٍ مع بقاء السياق'), L('muṣaḥḥaf · muḥarraf', 'المصحَّف · المحرَّف')],
        ],
    },
    'end': {
        'kind': 'tree', 'title': L('Whose words? Where the chain ends', 'إلى من ينتهي الإسناد'),
        'root': {'t': 'isnad', 'kids': [
            {'label': L('the Prophet ﷺ', 'النبي ﷺ'), 'kids': [{'t': 'marfu'}]},
            {'label': L('a Companion', 'الصحابي'), 'kids': [{'t': 'mawquf'}]},
            {'label': L('a Successor or later', 'التابعي فمن دونه'), 'kids': [{'t': 'maqtu'}]},
        ]},
        'foot': L('The mawqūf and the maqṭūʿ together are called athar.', 'ويقال للموقوف والمقطوع: الأثر.'),
    },
    'uluw': {
        'kind': 'tree', 'title': L('Elevation (fewer links)', 'العلو'),
        'root': {'t': 'uluw', 'kids': [
            {'label': L('absolute', 'مطلق'), 'sub': L('to the Prophet ﷺ', 'إلى النبي ﷺ')},
            {'label': L('relative', 'نسبي'), 'sub': L('to a great imam or compiler', 'إلى إمامٍ أو مصنف'), 'kids': [
                {'t': 'muwafaqah', 'sub': L('meet his teacher', 'شيخه')},
                {'t': 'badal', 'sub': L('meet his teacher’s teacher', 'شيخ شيخه')},
                {'t': 'musawah', 'sub': L('as many links as him', 'مثل عدده')},
                {'t': 'musafahah', 'sub': L('as many as his student', 'مثل تلميذه')},
            ]},
        ]},
        'foot': L('The opposite of each kind is nuzūl (descent): more links.', 'ويقابل العلوَّ بأقسامه النزولُ.'),
    },
    'aqran': {
        'kind': 'table', 'title': L('Who narrates from whom', 'رواية الأقران وغيرها'),
        'cols': [L('The narrator reports from…', 'يروي الراوي عن…'), L('Name', 'اسمها')],
        'rows': [
            [L('a peer in age and teachers', 'قرينه في السن واللُّقِيّ'), 't:aqran'],
            [L('a peer, and the peer from him too', 'قرينه، والقرين عنه أيضًا'), 't:mudabbaj'],
            [L('someone younger or lesser', 'من هو دونه'), 't:akabir'],
        ],
    },
    'sigh': {
        'kind': 'scale', 'title': L('Formulas of transmission, from the highest', 'صيغ الأداء، من الأعلى'),
        'top': L('heard from the teacher', 'السماع من لفظ الشيخ'), 'bottom': L('weakest', 'أدناها'),
        'items': [
            L('“I heard” · “he narrated to me”', '«سمعتُ» · «حدثني»'),
            L('“he informed me” · “I read to him”', '«أخبرني» · «قرأتُ عليه»'),
            L('“it was read to him while I listened”', '«قُرئ عليه وأنا أسمع»'),
            L('“he told me” (anbaʾanī)', '«أنبأني»'),
            L('“he handed to me” (nāwalanī)', '«ناولني»'),
            L('“he told me in person” (shāfahanī)', '«شافهني»'),
            L('“he wrote to me”', '«كتب إليَّ»'),
            L('“from” (ʿan) and the like', '«عن» ونحوها'),
        ],
    },
    'names': {
        'kind': 'table', 'title': L('Narrators’ names that look alike', 'المتفق والمؤتلف والمتشابه'),
        'cols': [L('', ''), L('Written', 'الخط'), L('Pronounced', 'النطق'), L('People', 'الأشخاص')],
        'rows': [
            ['t:muttafiq', L('same', 'متفق'), L('same', 'متفق'), L('different', 'مختلفون')],
            ['t:mutalif', L('same', 'متفق'), L('different', 'مختلف'), L('different', 'مختلفون')],
            ['t:mutashabih', L('names same, fathers differ (or the reverse)', 'تتفق الأسماء وتختلف الآباء أو العكس'), None, None],
        ],
    },
    'grades': {
        'kind': 'scale', 'title': L('Grades of narrators', 'مراتب الرواة'),
        'top': L('highest accreditation', 'أرفع التعديل'), 'bottom': L('worst disparagement', 'أسوأ الجرح'),
        'items': [
            L('“the most reliable of people”', '«أوثق الناس»'),
            L('“thiqah thiqah” · “thiqah ḥāfiẓ”', '«ثقةٌ ثقة» · «ثقةٌ حافظ»'),
            L('… “shaykh” (lowest accreditation)', '… «شيخ» (أدنى التعديل)'),
            L('“soft” · “of poor memory” (mildest disparagement) …', '«ليّن» · «سيئ الحفظ» (أسهل الجرح) …'),
            L('“dajjāl” · “fabricator” · “great liar”', '«دجال» · «وضّاع» · «كذاب»'),
            L('“the greatest liar of people”', '«أكذب الناس»'),
        ],
        'split': 3,
    },
}
