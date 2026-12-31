import type { SectionIcon } from '@repo/shared/icons';
import type { Component } from 'svelte';
import FolderIcon from '@lucide/svelte/icons/folder';
import NewspaperIcon from '@lucide/svelte/icons/newspaper';
import BookOpenIcon from '@lucide/svelte/icons/book-open';
import DnaIcon from '@lucide/svelte/icons/dna';
import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
import SproutIcon from '@lucide/svelte/icons/sprout';
import LeafIcon from '@lucide/svelte/icons/leaf';
import MicroscopeIcon from '@lucide/svelte/icons/microscope';
import GraduationCapIcon from '@lucide/svelte/icons/graduation-cap';
import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
import ChartLineIcon from '@lucide/svelte/icons/chart-line';
import UsersIcon from '@lucide/svelte/icons/users';
import BriefcaseIcon from '@lucide/svelte/icons/briefcase';
import ScaleIcon from '@lucide/svelte/icons/scale';
import HeartPulseIcon from '@lucide/svelte/icons/heart-pulse';
import UtensilsIcon from '@lucide/svelte/icons/utensils';
import CameraIcon from '@lucide/svelte/icons/camera';
import MusicIcon from '@lucide/svelte/icons/eighth-notes';
import CpuIcon from '@lucide/svelte/icons/cpu';
import GlobeIcon from '@lucide/svelte/icons/globe';
import AtomIcon from '@lucide/svelte/icons/atom';
import FlaskConicalIcon from '@lucide/svelte/icons/flask-conical';
import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
import PillIcon from '@lucide/svelte/icons/pill';
import BabyIcon from '@lucide/svelte/icons/baby';
import PawPrintIcon from '@lucide/svelte/icons/paw-print';
import FishIcon from '@lucide/svelte/icons/fish';
import TreePineIcon from '@lucide/svelte/icons/tree-pine';
import MountainIcon from '@lucide/svelte/icons/mountain';
import SunIcon from '@lucide/svelte/icons/sun';
import DropletsIcon from '@lucide/svelte/icons/droplets';
import FlameIcon from '@lucide/svelte/icons/flame';
import RecycleIcon from '@lucide/svelte/icons/recycle';
import FactoryIcon from '@lucide/svelte/icons/factory';
import WrenchIcon from '@lucide/svelte/icons/wrench';
import TruckIcon from '@lucide/svelte/icons/truck';
import PlaneIcon from '@lucide/svelte/icons/plane';
import BikeIcon from '@lucide/svelte/icons/person-cycling';
import MapPinIcon from '@lucide/svelte/icons/map-pin';
import LandmarkIcon from '@lucide/svelte/icons/landmark';
import Building2Icon from '@lucide/svelte/icons/building-complex';
import HouseIcon from '@lucide/svelte/icons/house';
import StoreIcon from '@lucide/svelte/icons/store';
import ShoppingCartIcon from '@lucide/svelte/icons/shopping-cart';
import WalletIcon from '@lucide/svelte/icons/wallet';
import GavelIcon from '@lucide/svelte/icons/gavel';
import FileTextIcon from '@lucide/svelte/icons/file-text';
import CalendarIcon from '@lucide/svelte/icons/calendar';
import MegaphoneIcon from '@lucide/svelte/icons/megaphone';
import MicIcon from '@lucide/svelte/icons/mic';
import VideoIcon from '@lucide/svelte/icons/video';
import PaletteIcon from '@lucide/svelte/icons/palette';
import CodeIcon from '@lucide/svelte/icons/code';
import DatabaseIcon from '@lucide/svelte/icons/database';
import SmartphoneIcon from '@lucide/svelte/icons/smartphone';
import TrophyIcon from '@lucide/svelte/icons/trophy';
import DumbbellIcon from '@lucide/svelte/icons/dumbbell';
import FilmIcon from '@lucide/svelte/icons/film';
import LibraryIcon from '@lucide/svelte/icons/library';
import HandshakeIcon from '@lucide/svelte/icons/handshake';
import HeartIcon from '@lucide/svelte/icons/heart';
import RocketIcon from '@lucide/svelte/icons/rocket';

/**
 * Componentes de los iconos de sección. Se importan uno a uno para no incluir
 * toda la librería. Si `SECTION_ICONS` cambia, este mapa deja de compilar.
 * Algunos nombres son alias de Lucide (`music` es `eighth-notes`): se importa el archivo actual.
 */
export const SECTION_ICON_COMPONENTS: Record<SectionIcon, Component> = {
  'folder': FolderIcon,
  'newspaper': NewspaperIcon,
  'book-open': BookOpenIcon,
  'dna': DnaIcon,
  'shield-check': ShieldCheckIcon,
  'sprout': SproutIcon,
  'leaf': LeafIcon,
  'microscope': MicroscopeIcon,
  'graduation-cap': GraduationCapIcon,
  'lightbulb': LightbulbIcon,
  'chart-line': ChartLineIcon,
  'users': UsersIcon,
  'briefcase': BriefcaseIcon,
  'scale': ScaleIcon,
  'heart-pulse': HeartPulseIcon,
  'utensils': UtensilsIcon,
  'camera': CameraIcon,
  'music': MusicIcon,
  'cpu': CpuIcon,
  'globe': GlobeIcon,
  'atom': AtomIcon,
  'flask-conical': FlaskConicalIcon,
  'stethoscope': StethoscopeIcon,
  'pill': PillIcon,
  'baby': BabyIcon,
  'paw-print': PawPrintIcon,
  'fish': FishIcon,
  'tree-pine': TreePineIcon,
  'mountain': MountainIcon,
  'sun': SunIcon,
  'droplets': DropletsIcon,
  'flame': FlameIcon,
  'recycle': RecycleIcon,
  'factory': FactoryIcon,
  'wrench': WrenchIcon,
  'truck': TruckIcon,
  'plane': PlaneIcon,
  'bike': BikeIcon,
  'map-pin': MapPinIcon,
  'landmark': LandmarkIcon,
  'building-2': Building2Icon,
  'house': HouseIcon,
  'store': StoreIcon,
  'shopping-cart': ShoppingCartIcon,
  'wallet': WalletIcon,
  'gavel': GavelIcon,
  'file-text': FileTextIcon,
  'calendar': CalendarIcon,
  'megaphone': MegaphoneIcon,
  'mic': MicIcon,
  'video': VideoIcon,
  'palette': PaletteIcon,
  'code': CodeIcon,
  'database': DatabaseIcon,
  'smartphone': SmartphoneIcon,
  'trophy': TrophyIcon,
  'dumbbell': DumbbellIcon,
  'film': FilmIcon,
  'library': LibraryIcon,
  'handshake': HandshakeIcon,
  'heart': HeartIcon,
  'rocket': RocketIcon,
};
