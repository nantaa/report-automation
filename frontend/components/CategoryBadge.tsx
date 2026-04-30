import { Category } from '@/lib/types';

const colorMap: Record<Category, string> = {
  Dev:      'bg-blue-100 text-blue-700 border-blue-200',
  Meeting:  'bg-yellow-100 text-yellow-700 border-yellow-200',
  Support:  'bg-orange-100 text-orange-700 border-orange-200',
  Design:   'bg-purple-100 text-purple-700 border-purple-200',
  Research: 'bg-teal-100 text-teal-700 border-teal-200',
  Admin:    'bg-slate-100 text-slate-600 border-slate-200',
  Other:    'bg-gray-100 text-gray-600 border-gray-200',
};

export default function CategoryBadge({ category }: { category: Category }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${colorMap[category]}`}>
      {category}
    </span>
  );
}
