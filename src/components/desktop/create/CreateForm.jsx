'use client';

import { CreateParams } from './createContext';
import SurveyCreate from './SurveyCreate';
import QuoteCreate from './QuoteCreate';
import ProjectCreate from './ProjectCreate';
import PreCheckCreate from './PreCheckCreate';

const FORMS = { survey: SurveyCreate, quote: QuoteCreate, project: ProjectCreate, precheck: PreCheckCreate };
export const TYPE_BY_PATH = { '/felmeres/uj': 'survey', '/ajanlatok/uj': 'quote', '/projektek/uj': 'project', '/elozetesek/uj': 'precheck' };

export default function CreateForm({ type, params, onClose }) {
  const Form = FORMS[type];
  if (!params) return <Form />; // opened by its own route: the URL says it all
  return (
    <CreateParams.Provider value={{ params, onClose }}>
      <Form />
    </CreateParams.Provider>
  );
}
